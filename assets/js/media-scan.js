// Dipakai bersama oleh Manajemen Media & Asset Copier agar daftar asetnya identik.
window.collectAdminMediaFiles = async function (adminIds, rootListRes) {
        // Kumpulkan semua file Admin:
        // - Semua folder root SELAIN 'users' (seperti 'templates', 'admin', dll.)
        // - Ditambah file root level (jika ada)
        // - Ditambah folder 'users/{adminId}' milik akun role admin (jika pernah ada upload admin di sana)
        const collectedFiles = [];
        const seenPaths = new Set();

        const pushFiles = (filesList) => {
          for (const f of filesList) {
            if (!f?.path || seenPaths.has(f.path)) continue;
            seenPaths.add(f.path);
            collectedFiles.push(f);
          }
        };

        const rootItems = Array.isArray(rootListRes.data) ? rootListRes.data : [];
        const prefixesToScan = [];

        for (const item of rootItems) {
          if (!item || !item.name || item.name === '.emptyFolderPlaceholder') continue;
          if (item.id === null) {
            if (item.name === 'users') {
              for (const aid of adminIds) {
                prefixesToScan.push(`users/${aid}`);
              }
            } else {
              prefixesToScan.push(item.name);
            }
          } else {
            const size = Number(item.metadata?.size || item.size || 0);
            pushFiles([{
              path: item.name,
              name: item.name,
              size: Number.isFinite(size) ? size : 0,
              mimetype: item.metadata?.mimetype || '',
              created_at: item.created_at || null,
              updated_at: item.updated_at || null
            }]);
          }
        }

        // Pastikan folder default admin juga dicek jika root list kosong karena batasan
        if (!rootItems.length) {
          prefixesToScan.push('templates', 'admin');
          for (const aid of adminIds) prefixesToScan.push(`users/${aid}`);
        }

        await Promise.all(prefixesToScan.map(async (prefix) => {
          try {
            const res = await window.listStorageFolderRecursive(prefix);
            if (Array.isArray(res.files)) pushFiles(res.files);
          } catch (e) {
            console.warn('Scan prefix notice:', prefix, e);
          }
        }));

        return collectedFiles;
};
