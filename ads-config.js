/* =========================================================
   ANINOVA — ad network configuration
   ---------------------------------------------------------
   The site has 5 ad slots:
     top    -> top leaderboard (728x90)
     feed   -> in-feed card inside the anime grid (300x250)
     rect   -> sticky rectangle beside the weekly schedule (300x600)
     anchor -> closable bottom anchor bar (728x90)
     player -> banner under the video player inside the anime modal (300x250)

   ★ EASIEST + MOST USED FOR ANIME SITES: ADSTERRA ★
   ---------------------------------------------------------
   1) Sign up at https://adsterra.com (Publisher) and add your domain.
   2) Pick ad format:
      a) Social Bar or Popunder (recommended, one script for the whole site):
         Adsterra panel gives a single <script src="//pl..../script.js"></script>.
         Paste it into  global: '...'  below. Done — every page loads it
         once after the visitor accepts the consent banner.
      b) Banners (optional, extra income):
         Create a Banner ad unit for your domain, copy its 32-char KEY and
         put it in  adsterra.banners.<slot>:  'KEY'  (shorthand) or
         { key: 'KEY', width: 728, height: 90 }  to force a size.
         Default sizes per slot: top 728x90 · feed 300x250 · rect 300x600 ·
         anchor 728x90 · player 300x250. Each banner renders in its own
         isolated frame and is auto-scaled down on mobile.
   3) Paste Adsterra's ads.txt lines (if they give you any) into ADS_TXT in .env.

   OTHER OPTIONS
   -------------
   4) Google AdSense — paste publisher id + slot ids:
        adsense: {
          client: 'ca-pub-1234567890123456',
          slots: { top: '1111111111', feed: '2222222222', rect: '3333333333', anchor: '4444444444', player: '5555555555' }
        }
      The AdSense script loads after consent (or immediately if consent:false).
      Auto ads: enable it in your AdSense dashboard for this domain.
   5) Custom network (Monetag, PropellerAds, HilltopAds, direct banner...):
        custom: { top: '<script ...>', feed: '', rect: '', anchor: '', player: '' }
      Paste the code exactly as your network gives it (HTML/script/iframe).
      Priority per slot: custom > adsterra > adsense.
   6) Network-wide script (Monetag Multitag, HilltopAds global tag...):
        global: '<script src="..."></script>'
      Loaded once after consent (or immediately when consent:false).

   /ads.txt is generated automatically from adsense.client
   (google.com, pub-XXXX, DIRECT, f08c47fec0942fa0).
   For other networks add their lines to ADS_TXT in .env.

   Consent banner: when at least one ad is configured, visitors see a
   cookie/ads banner first; ads load only after "موافق". Set
   consent: false to load ads immediately (check your network rules and
   your visitors' jurisdiction first).

   While everything is empty the site shows neutral placeholders.
   Real earnings need an approved network account + live traffic + a real
   domain on HTTPS. See README.md → "الإعلانات والربح".
   ========================================================= */
window.ANINOVA_ADS = {
  consent: false,

  /* Adsterra banners — paste the banner KEY from your Adsterra dashboard.
     string shorthand: '32charhexkey'  OR  { key: '...', width: 728, height: 90 } */
  adsterra: {
    banners: {
      top: null,
      feed: null,
      rect: null,
      anchor: null,
      player: null
    }
  },

  /* Site-wide scripts loaded once after consent (Adsterra Popunder + Social Bar, Monetag Multitag...).
     Adsterra — website ID 6319096:
       Popunder   (unit 3313249): https://abscloud.org/1/183a3e5e6815b9481b5165286fc8baaa
       Social Bar (unit 3313250): https://bauval.org/14/2b537edf45137c50fe0dce7ab65a8c0d
     To turn one format off, delete its <script> tag below. */
  global: '<script data-cfasync="false" src="https://abscloud.org/1/183a3e5e6815b9481b5165286fc8baaa"></script>\n' +
          '<script data-cfasync="false" src="https://bauval.org/14/2b537edf45137c50fe0dce7ab65a8c0d"></script>',

  adsense: {
    client: '',
    slots: {
      top: '',
      feed: '',
      rect: '',
      anchor: '',
      player: ''
    }
  },

  custom: {
    top: '',
    feed: '',
    rect: '',
    anchor: '',
    player: ''
  }
};
