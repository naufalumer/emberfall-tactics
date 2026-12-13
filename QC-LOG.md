# Emberfall Tactics QC log

Built fresh in-window on 13 Dec 2026 for make.fun's
best-turn-based-tactics-game-20261213-1600 bounty.

- Logic tests (movement costs, river/wall blocking, sight lines, cover,
  flank and high-ground damage, attack legality, enemy AI kill-taking and
  vent avoidance, beacon/elimination/wipe winners, and full-battle
  simulations of all three missions): 90 pass, 0 fail. Greedy heroes using
  abilities win mission 1 12/12 (avg 4.3 turns), mission 2 11/12 (6.4),
  mission 3 12/12 (4.7).
- Headless Chromium play-test: boot, move, Shield Wall, overwatch, full
  enemy phase into turn 2, a ranged kill-shot forecast, Ember Nova for
  exactly 6 on the brute, victory overlay. Zero console errors.
- Screenshots are real 1280x800 renders of staged mid-battle scenes
  (`?shot=cover|nova|beacon|victory`), each under 256 KiB, visually
  checked for overlap and clipping.
- No network requests, no vendored libraries, no build step: canvas art
  and WebAudio sound are generated in code.
