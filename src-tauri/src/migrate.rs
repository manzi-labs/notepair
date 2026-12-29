//! The app was named Lanote, and its identifier decides where its data is kept.

use std::{fs, io, path::Path};

/// Copy what the old name left behind, except anything already here.
/// The old folder stays as a backup.
pub fn from_lanote(data: &Path) -> io::Result<()> {
    let old = data.with_file_name("com.viri.lanote-app");
    for name in [
        "sync",
        "settings.json",
        "vaults.json",
        "devices.json",
        "device.key",
    ] {
        let (source, target) = (old.join(name), data.join(name));
        if !source.try_exists()? || target.try_exists()? {
            continue;
        }
        fs::create_dir_all(data)?;
        // Renamed into place, so an interrupted copy is never mistaken for a finished one.
        let partial = data.join(format!("{name}.migrating"));
        if partial.is_dir() {
            fs::remove_dir_all(&partial)?;
        }
        copy(&source, &partial)?;
        fs::rename(partial, target)?;
    }
    Ok(())
}

fn copy(source: &Path, target: &Path) -> io::Result<()> {
    if !source.is_dir() {
        return fs::copy(source, target).map(|_| ());
    }
    fs::create_dir(target)?;
    for item in fs::read_dir(source)? {
        let item = item?;
        copy(&item.path(), &target.join(item.file_name()))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn old_data_is_copied_once_and_never_overwrites() {
        let tmp = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
        let old = tmp.join("com.viri.lanote-app");
        let new = tmp.join("com.viri.notepair");
        from_lanote(&new).unwrap();
        assert!(!new.exists());

        fs::create_dir_all(old.join("sync/vault")).unwrap();
        fs::write(old.join("sync/vault/note"), "history").unwrap();
        fs::write(old.join("device.key"), "key").unwrap();
        fs::write(old.join("settings.json"), "old").unwrap();
        fs::create_dir_all(new.join("sync.migrating/half")).unwrap();
        fs::write(new.join("settings.json"), "new").unwrap();
        from_lanote(&new).unwrap();
        let read = |name: &str| fs::read_to_string(new.join(name)).unwrap();
        assert_eq!(read("sync/vault/note"), "history");
        assert_eq!(read("device.key"), "key");
        assert_eq!(read("settings.json"), "new");
        assert!(!new.join("sync.migrating").exists());
        assert!(old.join("device.key").exists());

        fs::write(new.join("device.key"), "changed").unwrap();
        from_lanote(&new).unwrap();
        assert_eq!(read("device.key"), "changed");
        fs::remove_dir_all(tmp).unwrap();
    }
}
