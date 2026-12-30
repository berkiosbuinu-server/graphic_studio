//! Paquet ajouté à la fin du programme d'installation : [stub][paquet][taille u64 LE][repère].
//! La recherche part de la fin : une signature Authenticode ajoutée après le repère reste acceptée.

const MARKER: &[u8; 8] = b"BKSFX\x00\x01\x00";

#[allow(dead_code)] // utilisé par bksp, pas par bksp-setup
pub fn append(mut stub: Vec<u8>, package: &[u8]) -> Vec<u8> {
    stub.extend_from_slice(package);
    stub.extend_from_slice(&(package.len() as u64).to_le_bytes());
    stub.extend_from_slice(MARKER);
    stub
}

#[allow(dead_code)] // utilisé par bksp-setup, pas par bksp
pub fn find(exe: &[u8]) -> Option<&[u8]> {
    let mut end = exe.len();
    while end >= MARKER.len() + 8 {
        let start_marker = end - MARKER.len();
        if &exe[start_marker..end] == MARKER {
            let size_at = start_marker - 8;
            let mut raw = [0u8; 8];
            raw.copy_from_slice(&exe[size_at..start_marker]);
            let size = u64::from_le_bytes(raw);
            if size >= 4 && size <= size_at as u64 {
                let package = &exe[size_at - size as usize..size_at];
                if package.starts_with(b"BKSP") { return Some(package); }
            }
        }
        end -= 1;
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn retrouve_le_paquet_meme_apres_une_signature() {
        let package = b"BKSPcontenu".to_vec();
        let mut exe = append(b"MZ-stub".to_vec(), &package);
        assert_eq!(find(&exe), Some(package.as_slice()));
        exe.extend_from_slice(&[0u8; 4096]); // table de certificats ajoutée par signtool
        assert_eq!(find(&exe), Some(package.as_slice()));
    }

    #[test]
    fn refuse_un_programme_sans_paquet() {
        assert_eq!(find(b""), None);
        assert_eq!(find(b"MZ-stub-seul-sans-repere"), None);
        assert_eq!(find(MARKER), None);
    }
}
