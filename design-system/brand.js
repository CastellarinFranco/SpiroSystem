(function () {
  'use strict';

  var BRAND = Object.freeze({
    name: 'Spiro',
    appName: 'SpiroSystem',
    tagline: 'Taller de Impresión 3D',
    logoPath: './assets/logo-wordmark-dark.jpg',
    iconPath: './assets/logo-icon-dark.jpg',
    provisionalLogo: false
  });

  function applyBrandBindings(root) {
    var scope = root || document;
    var nameNodes = scope.querySelectorAll('[data-brand-name]');
    for (var i = 0; i < nameNodes.length; i++) {
      nameNodes[i].textContent = BRAND.name;
    }

    var appNodes = scope.querySelectorAll('[data-brand-app-name]');
    for (var j = 0; j < appNodes.length; j++) {
      appNodes[j].textContent = BRAND.appName;
    }

    var taglineNodes = scope.querySelectorAll('[data-brand-tagline]');
    for (var k = 0; k < taglineNodes.length; k++) {
      taglineNodes[k].textContent = BRAND.tagline;
    }
  }

  window.SPIRO_BRAND = BRAND;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      applyBrandBindings(document);
    });
  } else {
    applyBrandBindings(document);
  }
})();
