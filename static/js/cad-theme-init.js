(function () {
    try {
        var VALID_MODES = { cad: true, dark: true, blueprint: true, plain: true };
        var mode = localStorage.getItem('archub_view_mode');
        if (!VALID_MODES[mode]) {
            if (sessionStorage.getItem('archub_cad_blueprint') === 'true') {
                mode = 'blueprint';
            } else if (localStorage.getItem('archub_cad_theme') === 'dark') {
                mode = 'dark';
            } else if (localStorage.getItem('archub_cad_enabled') === 'false') {
                mode = 'plain';
            } else {
                mode = 'cad';
            }
        }
        var root = document.documentElement;
        root.classList.remove('cad-dark', 'cad-blueprint', 'cad-plain');
        if (mode === 'dark') {
            root.classList.add('cad-dark');
        } else if (mode === 'blueprint') {
            root.classList.add('cad-blueprint');
        } else if (mode === 'plain') {
            root.classList.add('cad-plain');
        }
        root.dataset.viewMode = mode;
    } catch (e) {
        // Ignore storage errors in restricted browsing modes.
    }
})();
