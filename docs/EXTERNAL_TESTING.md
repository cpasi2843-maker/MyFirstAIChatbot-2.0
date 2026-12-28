# External Testing Guide — MyFirstAIChatbot 2.0 (Staging)

Welcome! Thank you for helping test **MyFirstAIChatbot 2.0** on staging.

> **Privacy & Safety Note:** Please do **not** share passwords, API keys, bank details, or sensitive personal information in any test chat or feedback form. Conversations are stored privately in **your own browser's `localStorage`** and are never shared with other visitors.

---

## Tester Checklist (11 Steps)

Open the shared **staging HTTPS URL** provided by the project owner, then work through each item:

1. **Open the staging URL** — Confirm it loads over HTTPS with a padlock icon and zero browser security warnings.
2. **Initial loading & visual quality** — Confirm the **Aurora Dark** theme, glowing digital clock (`IST` / local time & date), floating 3D badge, greeting, and 4 starter cards render cleanly with no broken images or box borders.
3. **Start a New Chat** — Click `+ New Chat` (or press `Ctrl+Shift+O`) and confirm a clean welcome screen appears.
4. **Send different types of questions** — Try:
   - A casual question (`"Hello bhai, what's up?"`)
   - A date/time question (`"What is today's date, day, and current time?"` + `"What day will 1 January 2027 be?"`)
   - A coding question (`"Write a short JavaScript function and explain it with a table."`)
5. **Response accuracy, formatting & speed** — Verify real-time streaming feels smooth, code blocks highlight nicely, `Copy` / `Wrap` / `Save` work, and date/time answers match your real clock.
6. **Test all AI personality modes** — Switch between **Buddy**, **Architect**, **Coach**, and **Concise** and confirm responses noticeably adapt.
7. **Test model & language selection** — Switch between **Helium**, **Flash-Lite**, **4 Neon**, and **4 Carbon**, and test voice language choices (`EN`, `HI`, `Hinglish`).
8. **Test voice features**
   - **Mic input:** Click the mic icon, allow microphone permission, speak a short sentence, click **Done** (check soft Aurora Cyan/Lavender waveform — no harsh red glow!), verify editable text appears without auto-sending. Also test **Cancel** and denying mic permission once if possible.
   - **Voice output (TTS):** Click **Listen** on an AI reply, test **Pause**, **Resume**, **Stop**, switching to another reply's **Listen**, and filtering voices (`All` / `EN` / `HI`).
9. **Chat history & management** — Search chats (`Ctrl+K`), reload the page (confirm `?chat=<id>` restores the conversation), **Pin/Unpin**, inline **Rename**, **Regenerate**, **Edit & resend**, **Export** (`.md` & `.json`), and **Delete** (only your own test chat!).
10. **Mobile & tablet responsiveness** — Open on a phone or narrow browser window (`~390px`), check sidebar drawer, top bar, digital clock, composer, and zero horizontal scrolling.
11. **Themes & visible errors** — Toggle **Aurora** ↔ **Obsidian**, check that the `Test` button in the sidebar footer reports ready, and note any stuck spinners, cut-off text, or console errors (`F12 → Console`).

---

## Feedback Template (Copy & Fill Out)

```markdown
### MyFirstAIChatbot 2.0 — Tester Feedback

- **Tester Name / Initials (optional):**
- **Device & OS:** (e.g., Windows 11 laptop / Android 14 phone / iPhone iOS 18)
- **Browser & Version:** (e.g., Chrome 131 / Edge / Safari / Firefox)
- **Theme Tested:** Aurora / Obsidian / Both
- **Feature Tested:** (e.g., Voice Input - Hindi, Digital Clock, Model Picker, Export)
- **Expected Behaviour:**
- **Actual Behaviour:**
- **Bug Description (if any):**
- **Steps to Reproduce:**
  1.
  2.
  3.
- **Screenshot / Screen Recording Link (optional):**
- **Overall UX Rating (1–5):**
- **What did you like most?**
- **One thing to improve:**
```
