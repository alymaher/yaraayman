// Runs first so the page opens in the saved theme (no flash). Default is light.
(function(){var t=localStorage.getItem('yaraTheme');if(!t){t='light';localStorage.setItem('yaraTheme',t)}document.documentElement.setAttribute('data-theme',t)})();
