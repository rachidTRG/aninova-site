/* =========================================================
   ANINOVA — episode server sources
   ---------------------------------------------------------
   Optional file fallback: you can add episode links from the admin panel at
   /admin (saved in the database, merged first) or put them here. Structure:

     window.ANINOVA_SOURCES = {
       <anime id>: {
         "<episode key>": [ { server, url }, ... ]
       }
     };

   - anime id      : the id used in app.js / data.js (slayer, titan, frieren, ...)
   - episode key   : "1", "2", "3" ... for normal episodes
                     "s1", "s2" ...    for specials
   - each server   : { server: "mega", url: "https://mega.nz/file/..." }
                     or just the URL string — the server is detected from it.

   Supported server keys:
     mega · 4shared · gdrive · mediafire · streamwish · filemoon · doodstream
     mixdrop · voe · vidhide · uqload · dailymotion · vk · okru · youtube
     direct (mp4/webm file) · or any other embed URL.

   Notes:
     - MEGA: paste the normal share link (https://mega.nz/file/ID#KEY) or the
       embed link (https://mega.nz/embed/ID#KEY) — both work.
     - 4shared: paste the normal video link or the embed link
       (https://www.4shared.com/web/embed/file/ID/) — both work.
     - Google Drive: normal share links are converted to /preview automatically.
     - Direct: a .mp4 / .webm URL plays in the built-in HTML5 player.
     - The first server in each list is selected by default; the rest show as
       server buttons under the player (MEGA, 4shared, ...).
   ========================================================= */
window.ANINOVA_SOURCES = {
  // ------------------------------------------------------------------
  // Example — replace with your uploads, then uncomment:
  //
  // slayer: {
  //   "1": [
  //     { server: "mega", url: "https://mega.nz/file/XXXXXXXX#YYYYYYYYYYYYYYYY" },
  //     { server: "4shared", url: "https://www.4shared.com/video/XXXXXXXX/slayer-ep1.html" },
  //     { server: "gdrive", url: "https://drive.google.com/file/d/XXXXXXXX/view?usp=sharing" }
  //   ],
  //   "2": [
  //     { server: "mega", url: "https://mega.nz/file/AAAAAAAA#BBBBBBBBBBBBBBBB" }
  //   ]
  // },
  // ------------------------------------------------------------------
};
