/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "pwa-maskable-512x512.png",
    "revision": "deefcf2d8f43ae41178e3a0510e7956b"
  }, {
    "url": "pwa-512x512.png",
    "revision": "018e7521d0e260a161ae9844290b1481"
  }, {
    "url": "pwa-192x192.png",
    "revision": "67d6f3ff34f8e029052d06cd25bce9f9"
  }, {
    "url": "privacy.html",
    "revision": "df20ff21907144f7e59f7bafb29b3b8a"
  }, {
    "url": "index.html",
    "revision": "3a64736dd9ef48c80114667cbaf25307"
  }, {
    "url": "icon.svg",
    "revision": "bd7514309adac119fb1dc2d993fe6334"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "b376677b564e3caf9e658099ec69cbd7"
  }, {
    "url": "assets/index-Bs6PlASN.js",
    "revision": null
  }, {
    "url": "assets/index-Bb5l0s9c.css",
    "revision": null
  }, {
    "url": "assets/aistudio/num_ris__20261228-1431_88a83485.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261225_001507_TikTok_Lite_7ce2d9f3.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261225_001455_TikTok_Lite_421274f7.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261225_001449_TikTok_Lite_81b631b2.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261225_001431_TikTok_Lite_dc2f235f.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261225_001428_TikTok_Lite_7aa9877d.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261225_001424_TikTok_Lite_de21178a.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261225_001418_TikTok_Lite_21bda413.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261225_001333_TikTok_Lite_465e6b81.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261225_001057_TikTok_Lite_f0be59a6.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261225_001038_TikTok_Lite_8b32d8fe.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261225_001033_TikTok_Lite_984f520b.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261225_001024_TikTok_Lite_1cbda91e.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261225_001019_TikTok_Lite_9a1eca8b.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261224_144947_TikTok_Lite_7e18550d.jpg",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "b376677b564e3caf9e658099ec69cbd7"
  }, {
    "url": "icon.svg",
    "revision": "bd7514309adac119fb1dc2d993fe6334"
  }, {
    "url": "pwa-192x192.png",
    "revision": "67d6f3ff34f8e029052d06cd25bce9f9"
  }, {
    "url": "pwa-512x512.png",
    "revision": "018e7521d0e260a161ae9844290b1481"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "deefcf2d8f43ae41178e3a0510e7956b"
  }, {
    "url": "manifest.webmanifest",
    "revision": "614894869e30f66f0d74aaae347069ed"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html")));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 20,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
