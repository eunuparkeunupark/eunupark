# WhyDesign

A browser-based canvas design editor: size presets, multi-page designs, shapes, lines, text, background opacity, center snap guides and PNG export. Single static `index.html`, no build step. Requires sign-in (WAE SSO). Designs are saved to the account in Firestore (`design_users/{uid}/projects|images`); large images (over ~900KB as data URL) stay in this browser only until Storage is enabled. Outside `*.eunupark.com` (local dev) it falls back to localStorage.
