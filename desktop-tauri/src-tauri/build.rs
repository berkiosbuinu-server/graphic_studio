// Déclare les commandes de l'application : Tauri génère une permission `allow-…` pour chacune.
// Toute commande ajoutée à `generate_handler!` doit aussi figurer ici et dans `capabilities/`.
const COMMANDS: &[&str] = &[
    "save_project",
    "open_project",
    "take_launch_project",
    "read_image_file",
    "pick_assets_folder",
    "read_data_file",
    "write_data_file",
    "open_application_window",
    "sqlite_save_form",
    "sqlite_load_form",
    "data_create",
    "data_list",
    "data_update",
    "data_delete",
    "workspace_read_file",
    "workspace_write_file",
    "workspace_list_folder",
    "workspace_create_folder",
    "workspace_delete_folder",
    "authorize_external_folder",
    "revoke_external_folders",
    "set_title",
    "open_external",
    "dirty_reply",
    "open_editor",
    "editor_dirty_reply",
];

fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .app_manifest(tauri_build::AppManifest::new().commands(COMMANDS)),
    )
    .expect("échec de la préparation Tauri");
}
