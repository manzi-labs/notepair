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
