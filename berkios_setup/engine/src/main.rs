use anyhow::{bail, Context, Result};
use clap::{Parser, Subcommand};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    fs::{self, File},
    io::{Read, Write},
    path::{Component, Path, PathBuf},
};
use walkdir::WalkDir;

mod sfx;

const MAGIC: &[u8; 4] = b"BKSP";
const FORMAT_VERSION: u16 = 1;
const HEADER_LEN: usize = 52; // magic(4) + version(2) + flags(2) + manifest_len(4) + payload_len(8) + sha256(32)

#[derive(Parser)]
#[command(name="bksp", version, about="BERKIOS SETUP — native package engine")]
struct Cli {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand)]
enum Commands {
    /// Create a .bksp package from an application directory.
    Pack {
        #[arg(long)] source: PathBuf,
        #[arg(long)] output: PathBuf,
        #[arg(long)] name: String,
        #[arg(long)] id: String,
        #[arg(long, default_value="1.0.0")] version: String,
        #[arg(long, default_value="")] publisher: String,
        #[arg(long, default_value="app.exe")] entrypoint: String,
        #[arg(long, default_value="windows-x64")] target: String,
        #[arg(long)] plan: Option<PathBuf>,
    },
    /// Verify package header, digest, compressed payload and file paths.
    Verify { package: PathBuf },
    /// Extract a verified package into a destination directory.
    Extract { package: PathBuf, #[arg(long)] to: PathBuf },
    /// Verify and install into a destination directory.
    Install { package: PathBuf, #[arg(long)] to: PathBuf },
    /// Build a self-contained Windows setup EXE embedding a BKSP package.
    BuildSetup { package: PathBuf, #[arg(long)] output: PathBuf, #[arg(long)] stub: Option<PathBuf> },
}

#[derive(Debug, Serialize, Deserialize)]
struct Manifest {
    format: String,
    app_id: String,
    name: String,
    version: String,
    publisher: String,
    entrypoint: String,
    target: String,
    files: Vec<FileRecord>,
    #[serde(default)] installer: InstallerOptions,
    #[serde(default)] file_associations: Vec<FileAssociation>,
    #[serde(default)] prerequisites: Vec<Prerequisite>,
    #[serde(default)] services: Vec<WindowsService>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
struct InstallerOptions {
    desktop_shortcut: bool, start_menu_shortcut: bool, create_uninstaller: bool,
    #[serde(default = "default_scope")] scope: String,
}
fn default_scope() -> String { "user".into() }
impl Default for InstallerOptions { fn default() -> Self { Self { desktop_shortcut: true, start_menu_shortcut: true, create_uninstaller: true, scope: default_scope() } } }
#[derive(Debug, Clone, Serialize, Deserialize)]
struct FileAssociation { extension: String, description: String }
#[derive(Debug, Clone, Serialize, Deserialize)]
struct Prerequisite {
    name: String,
    check: String,
    value: String,
    #[serde(default)] installer: String,
    #[serde(default)] args: Vec<String>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
struct WindowsService {
    name: String,
    display_name: String,
    executable: String,
    #[serde(default)] arguments: Vec<String>,
    #[serde(default = "default_service_start")] start: String,
    #[serde(default)] description: String,
}
fn default_service_start() -> String { "auto".into() }


#[derive(Debug, Serialize, Deserialize)]
struct FileRecord {
    path: String,
    size: u64,
    sha256: String,
}

fn sha256(bytes: &[u8]) -> String {
    let digest = Sha256::digest(bytes);
    digest.iter().map(|b| format!("{:02x}", b)).collect()
}

fn safe_relative(path: &Path) -> Result<String> {
    if path.as_os_str().is_empty() { bail!("empty file path"); }
    for component in path.components() {
        match component {
            Component::Normal(_) => {},
            _ => bail!("unsafe path in package: {}", path.display()),
        }
    }
    let value = path.to_str().context("package paths must be valid UTF-8")?
        .replace('\\', "/");
    if value.starts_with('/') || value.contains(':') || value.split('/').any(|p| p == ".." || p.is_empty()) {
        bail!("unsafe path in package: {value}");
    }
    Ok(value)
}

fn pack(source: &Path, output: &Path, name: String, id: String, version: String,
        publisher: String, entrypoint: String, target: String, plan: Option<PathBuf>) -> Result<()> {
    if !source.is_dir() { bail!("source directory does not exist: {}", source.display()); }
    let mut records = Vec::new();
    let mut tar_bytes = Vec::new();
    {
        let mut builder = tar::Builder::new(&mut tar_bytes);
        for item in WalkDir::new(source).follow_links(false).min_depth(1) {
            let item = item?;
            let path = item.path();
            if item.file_type().is_symlink() { bail!("symbolic links are not supported: {}", path.display()); }
            if !item.file_type().is_file() { continue; }
            let relative = path.strip_prefix(source)?;
            let rel = safe_relative(relative)?;
            let data = fs::read(path).with_context(|| format!("reading {}", path.display()))?;
            records.push(FileRecord { path: rel.clone(), size: data.len() as u64, sha256: sha256(&data) });
            let mut header = tar::Header::new_gnu();
            header.set_size(data.len() as u64);
            header.set_mode(0o644);
            header.set_cksum();
            builder.append_data(&mut header, rel, data.as_slice())?;
        }
        builder.finish()?;
    }
    if records.is_empty() { bail!("source directory contains no files"); }
    records.sort_by(|a,b| a.path.cmp(&b.path));
    if !["windows-x64", "windows-x86", "windows-arm64"].contains(&target.as_str()) {
        bail!("unsupported target: {target}");
    }
    safe_relative(Path::new(&entrypoint))?;
    let mut installer = InstallerOptions::default();
    let mut file_associations = Vec::new();
    let mut prerequisites: Vec<Prerequisite> = Vec::new();
    let mut services: Vec<WindowsService> = Vec::new();
    if let Some(plan_path) = plan {
        let plan_json: serde_json::Value = serde_json::from_slice(&fs::read(&plan_path)
            .with_context(|| format!("reading build plan {}", plan_path.display()))?)?;
        if plan_json.get("format").and_then(|v| v.as_str()) != Some("BERKIOS_SETUP_BUILD_PLAN") {
            bail!("invalid BERKIOS SETUP build plan");
        }
        if let Some(opts) = plan_json.get("installer") {
            installer.desktop_shortcut = opts.get("desktopShortcut").and_then(|v| v.as_bool()).unwrap_or(true);
            installer.start_menu_shortcut = opts.get("startMenuShortcut").and_then(|v| v.as_bool()).unwrap_or(true);
            installer.create_uninstaller = opts.get("createUninstaller").and_then(|v| v.as_bool()).unwrap_or(true);
            installer.scope = opts.get("scope").and_then(|v| v.as_str()).unwrap_or("user").to_string();
        }
        if let Some(items) = plan_json.get("fileAssociations").and_then(|v| v.as_array()) {
            for item in items {
                let extension = item.get("extension").and_then(|v| v.as_str()).unwrap_or("").to_string();
                let description = item.get("description").and_then(|v| v.as_str()).unwrap_or("").to_string();
                if !extension.starts_with('.') || extension.len() < 2 || description.is_empty() { bail!("invalid file association in build plan"); }
                file_associations.push(FileAssociation { extension, description });
            }
        }
        if let Some(items) = plan_json.get("prerequisites").and_then(|v| v.as_array()) {
            for item in items {
                let name = item.get("name").and_then(|v| v.as_str()).unwrap_or("").to_string();
                let check = item.get("check").and_then(|v| v.as_str()).unwrap_or("").to_string();
                let value = item.get("value").or_else(|| item.get("command")).and_then(|v| v.as_str()).unwrap_or("").to_string();
                let installer = item.get("installer").and_then(|v| v.as_str()).unwrap_or("").to_string();
                let args = item.get("args").and_then(|v| v.as_array()).map(|a| a.iter().filter_map(|x| x.as_str().map(str::to_string)).collect()).unwrap_or_default();
                if name.is_empty() || value.is_empty() || !["file", "command"].contains(&check.as_str()) { bail!("invalid prerequisite in build plan: {name}"); }
                if !installer.is_empty() {
                    let safe = safe_relative(Path::new(&installer))?;
                    if !records.iter().any(|record| record.path == safe) {
                        bail!("prerequisite installer is not present in application source: {safe}");
                    }
                }
                prerequisites.push(Prerequisite { name, check, value, installer, args });
            }
        }
        if let Some(items) = plan_json.get("services").and_then(|v| v.as_array()) {
            for item in items {
                let name = item.get("name").and_then(|v| v.as_str()).unwrap_or("").to_string();
                let display_name = item.get("displayName").and_then(|v| v.as_str()).unwrap_or(&name).to_string();
                let executable = item.get("executable").and_then(|v| v.as_str()).unwrap_or("").to_string();
                let arguments = item.get("arguments").and_then(|v| v.as_array()).map(|a| a.iter().filter_map(|x| x.as_str().map(str::to_string)).collect()).unwrap_or_default();
                let start = item.get("start").and_then(|v| v.as_str()).unwrap_or("auto").to_string();
                let description = item.get("description").and_then(|v| v.as_str()).unwrap_or("").to_string();
                if name.is_empty() || executable.is_empty() || !["auto", "demand", "disabled"].contains(&start.as_str()) {
                    bail!("invalid Windows service declaration");
                }
                let safe = safe_relative(Path::new(&executable))?;
                if !records.iter().any(|record| record.path == safe) {
                    bail!("service executable is not present in application source: {safe}");
                }
                services.push(WindowsService { name, display_name, executable, arguments, start, description });
            }
        }
        if let Some(scope) = plan_json.get("installer").and_then(|v| v.get("scope")).and_then(|v| v.as_str()) {
            if !["user", "machine"].contains(&scope) { bail!("invalid installation scope"); }
            installer.scope = scope.to_string();
        }
    }
    let manifest = Manifest { format: "BKSP/1".into(), app_id: id, name, version, publisher,
        entrypoint, target, files: records, installer, file_associations, prerequisites, services };
    let manifest_bytes = serde_json::to_vec(&manifest)?;
    let compressed = zstd::stream::encode_all(tar_bytes.as_slice(), 9)?;
    let mut authenticated = Vec::with_capacity(manifest_bytes.len()+compressed.len());
    authenticated.extend_from_slice(&manifest_bytes);
    authenticated.extend_from_slice(&compressed);
    let digest = Sha256::digest(&authenticated);

    let mut out = File::create(output).with_context(|| format!("creating {}", output.display()))?;
    out.write_all(MAGIC)?;
    out.write_all(&FORMAT_VERSION.to_le_bytes())?;
    out.write_all(&0u16.to_le_bytes())?; // flags reserved
    out.write_all(&(manifest_bytes.len() as u32).to_le_bytes())?;
    out.write_all(&(compressed.len() as u64).to_le_bytes())?;
    out.write_all(&digest)?;
    out.write_all(&manifest_bytes)?;
    out.write_all(&compressed)?;
    println!("Package created: {}", output.display());
    println!("Application: {} {} | files: {}", manifest.name, manifest.version, manifest.files.len());
    Ok(())
}

struct PackageData { manifest: Manifest, compressed: Vec<u8> }

fn read_package(path: &Path) -> Result<PackageData> {
    let mut file = File::open(path).with_context(|| format!("opening {}", path.display()))?;
    let mut header = [0u8; HEADER_LEN];
    file.read_exact(&mut header).context("truncated BKSP header")?;
    if &header[0..4] != MAGIC { bail!("not a BKSP package"); }
    let version = u16::from_le_bytes([header[4], header[5]]);
    if version != FORMAT_VERSION { bail!("unsupported BKSP format version: {version}"); }
    let manifest_len = u32::from_le_bytes(header[8..12].try_into()?) as usize;
    let payload_len = u64::from_le_bytes(header[12..20].try_into()?) as usize;
    if manifest_len == 0 || manifest_len > 16*1024*1024 { bail!("invalid manifest length"); }
    if payload_len == 0 || payload_len > 8usize*1024*1024*1024 { bail!("invalid payload length"); }
    let mut manifest_bytes = vec![0; manifest_len];
    let mut compressed = vec![0; payload_len];
    file.read_exact(&mut manifest_bytes)?;
    file.read_exact(&mut compressed)?;
    let mut extra = [0u8; 1];
    if file.read(&mut extra)? != 0 { bail!("unexpected trailing data"); }
    let mut authenticated = Vec::with_capacity(manifest_len+payload_len);
    authenticated.extend_from_slice(&manifest_bytes);
    authenticated.extend_from_slice(&compressed);
    let digest = Sha256::digest(&authenticated);
    if digest.as_slice() != &header[20..52] { bail!("package integrity check failed (SHA-256 mismatch)"); }
    let manifest: Manifest = serde_json::from_slice(&manifest_bytes).context("invalid package manifest")?;
    if manifest.format != "BKSP/1" { bail!("manifest format mismatch"); }
    for record in &manifest.files { safe_relative(Path::new(&record.path))?; }
    Ok(PackageData { manifest, compressed })
}

fn verify(path: &Path) -> Result<PackageData> {
    let data = read_package(path)?;
    let tar_data = zstd::stream::decode_all(data.compressed.as_slice()).context("invalid Zstandard payload")?;
    let mut archive = tar::Archive::new(tar_data.as_slice());
    let mut seen = std::collections::HashSet::new();
    for entry in archive.entries()? {
        let mut entry = entry?;
        let p = entry.path()?.into_owned();
        let rel = safe_relative(&p)?;
        if !seen.insert(rel.clone()) { bail!("duplicate package path: {rel}"); }
        if !entry.header().entry_type().is_file() { bail!("package contains a non-regular file: {rel}"); }
        let mut bytes = Vec::new();
        entry.read_to_end(&mut bytes)?;
        let expected = data.manifest.files.iter().find(|f| f.path == rel)
            .with_context(|| format!("file missing from manifest: {rel}"))?;
        if bytes.len() as u64 != expected.size || sha256(&bytes) != expected.sha256 {
            bail!("file integrity check failed: {rel}");
        }
    }
    if seen.len() != data.manifest.files.len() { bail!("manifest/payload file count mismatch"); }
    println!("OK — {} {} ({} files)", data.manifest.name, data.manifest.version, seen.len());
    Ok(data)
}

fn extract(package: &Path, destination: &Path) -> Result<()> {
    let data = verify(package)?;
    fs::create_dir_all(destination)?;
    let tar_data = zstd::stream::decode_all(data.compressed.as_slice())?;
    let mut archive = tar::Archive::new(tar_data.as_slice());
    for entry in archive.entries()? {
        let mut entry = entry?;
        let rel = safe_relative(&entry.path()?.into_owned())?;
        let target = destination.join(&rel);
        if let Some(parent) = target.parent() { fs::create_dir_all(parent)?; }
        let mut output = File::create(&target)?;
        std::io::copy(&mut entry, &mut output)?;
    }
    println!("Files extracted to: {}", destination.display());
    Ok(())
}


/// Assemble Setup.exe = programme d'installation précompilé (bksp-setup) + paquet BKSP.
/// Aucune compilation Rust n'est nécessaire au moment de créer un installateur.
fn build_setup(package: &Path, output: &Path, stub: Option<PathBuf>) -> Result<()> {
    let verified = verify(package)?;
    let stub = match stub {
        Some(path) => path,
        None => std::env::current_exe()?.with_file_name(format!("bksp-setup{}", std::env::consts::EXE_SUFFIX)),
    };
    let stub_bytes = fs::read(&stub).with_context(|| format!(
        "setup stub not found: {} (run: cargo build --release)", stub.display()))?;
    let package_bytes = fs::read(package)?;
    if let Some(parent) = output.parent() {
        if !parent.as_os_str().is_empty() { fs::create_dir_all(parent)?; }
    }
    fs::write(output, sfx::append(stub_bytes, &package_bytes))
        .with_context(|| format!("writing {}", output.display()))?;
    println!("Standalone setup generated: {}", output.display());
    println!("Embedded package: {} {} ({} bytes)", verified.manifest.name, verified.manifest.version, package_bytes.len());
    Ok(())
}

fn main() -> Result<()> {
    let cli = Cli::parse();
    match cli.command {
        Commands::Pack { source, output, name, id, version, publisher, entrypoint, target, plan } =>
            pack(&source, &output, name, id, version, publisher, entrypoint, target, plan),
        Commands::Verify { package } => { verify(&package)?; Ok(()) },
        Commands::Extract { package, to } | Commands::Install { package, to } => extract(&package, &to),
        Commands::BuildSetup { package, output, stub } => build_setup(&package, &output, stub),
    }
}
