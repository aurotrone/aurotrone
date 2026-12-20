# Aurotrone rebrand plan (base: Aurotrone, MIT)
Rule: MIT license needs the original LICENSE file (Aurotrone Foundation copyright) kept in any distributed copy. Sab visible branding hat jayega, license file wahi rahega.

## Phase 1: user-visible branding
- package.json name (done), CLI command name, README/docs title, onboarding text
- config/data paths: ~/.aurotrone -> ~/.aurotrone (migration note needed)
- docs/ folder rewrite (36MB) as separate pass
- ui/ (131MB) strings, logo, theme

## Phase 2: internal naming (careful pass)
- 306k mentions across 40k files: automated sed is unsafe (URLs, npm names, channel API refs break)
- Approach: per-directory find/replace with build after each, start src/ -> extensions/ -> packages/
- Keep git history so upstream diffs still readable

## Phase 3: feature ports (one by one)
1. Agent Zero browser (browser-use style DOM annotate) - MIT, port approach
2. Sub-agent delegation pattern (Agent Zero)
3. Video generation: paid API (Runway/Kling/Veo) ya GPU open model - needs decision
4. Hermes-style tool routing (verify Hermes license before porting code)
