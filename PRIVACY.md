# Privacy Policy for Libertad

**Effective Date:** September 11, 2026  
**Last Updated:** September 14, 2026

**Libertad** ("we", "our", or "the extension") is committed to respecting and protecting your privacy. This Privacy Policy explains our practices regarding user data.

---

## 1. Information Collection and Use

* **No Personal Data Collected**: Libertad does **not** collect, store, sell, or transmit any personally identifiable information (such as your name, email address, IP address, browsing history, or keystrokes).
* **Local Settings Storage**: Your focus preferences (e.g. which elements to hide, selected focus preset) are saved strictly in your browser's local synchronization storage (`chrome.storage.sync`). This data remains solely within your browser account and is never accessible to us or any third parties.

---

## 2. Permissions & Third-Party Services

* **Storage Permission (`storage`)**: Used exclusively to remember your selected focus level and toggle choices across browser sessions.
* **Scripting Permission (`scripting`)**: Used solely to programmatically inject and activate content scripts on already-open YouTube tabs immediately upon installation or update without requiring a manual page reload.
* **Return YouTube Dislike API**: If the "Restore Dislikes" feature is enabled, the extension sends the public YouTube Video ID to `https://returnyoutubedislikeapi.com` solely to retrieve the aggregated like/dislike counts. No cookies, user identifiers, or personal data are included with these requests.
* **YouTube oEmbed Service**: If the "Untranslate Titles" feature is enabled, public YouTube video URLs are queried via YouTube's public oEmbed endpoint solely to retrieve the creator's original video title in their native language. No user credentials, cookies, browsing history, or personal identifiers are transmitted with these requests.
* **SponsorBlock API (`https://sponsor.ajay.app`)**: If the "Skip In-Video Sponsors" feature is enabled, only a 4-character SHA-256 hash prefix of the YouTube Video ID (k-anonymity) is sent to the SponsorBlock public API solely to retrieve community-submitted segment timestamps (sponsorships, self-promotions, and interaction reminders), with exact matching performed locally. No cookies, user identifiers, accounts, or personal data are included with these requests.
* **No Analytics or Trackers**: Libertad contains zero telemetry, analytics, tracking scripts, or advertisements.

---

## 3. Changes to This Policy

If we update this Privacy Policy in the future, revisions will be published directly to this repository with an updated effective date.

---

## 4. Contact & Transparency

Libertad is an open-source project created and maintained by **[HumbleDev-tech](https://github.com/HumbleDev-tech)**.

For questions, security disclosures, or feedback regarding this policy, please open an issue on the official GitHub repository:
- **Repository**: [https://github.com/HumbleDev-tech/Focus_extension](https://github.com/HumbleDev-tech/Focus_extension)

