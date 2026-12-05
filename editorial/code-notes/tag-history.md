# Sample tag history: the tags are on the pre-GA history (2026-12-04)

This is a read-only investigation of `sample/`. No git state was changed. The repair is
`editorial/code-notes/retag.sh`, which you run yourself (section 7).

## 1. Summary

- **The tags are on the wrong history.** All 174 `chNN-sMM` tags and `v1.0.0` in `sample/` point at
  the **pre-GA** history: `refs/backup/pre-ga/*`, which was `main` before 2026-12-03. `main` (and
  `origin/main`, `a55fa7b`) is the GA history from the third GA pass. Only `ch01-s02`, `-s03`, `-s04`
  and `-s06` are ancestors of `main`, because the GA rewrite kept those four commits.
- **Main is right.** The book quotes main's commits. 427 tagged listings: 420 match both histories,
  **7 match only main and 0 match only the tags**. The book also quotes main's hashes (`50fc3ca`,
  `0aa829a`, `4591cf5`, `a55fa7b`) and main's `--stat` totals for 21.10.
- **Root cause.** The third GA pass (2026-12-03 23:12) re-pointed every tag correctly. Then, between
  the gc at 2026-12-04 00:34 and 16:07 the same day, the local tags were overwritten with
  **origin's** tags, which had not been pushed since 2026-11-06. The local and remote tag sets are now
  the same objects, one for one. That includes `ch21-s10` at its old 11-05 commit `7946730`, which
  the local repo had itself replaced on 11-16. The branches were force-pushed (GitHub `pushed_at`
  2026-12-04 23:07Z). The planned `git push --force --tags` (errata, GA edition) never ran. The
  most likely command is a forced tag fetch (`git fetch --tags --force`; `FETCH_HEAD`, written at
  16:07, lists all tags). Tag updates are not in any reflog, so the exact command cannot be
  recovered.
- **Nothing is lost.** The correct tag objects still exist: 95 through `refs/backup/ga-pass2/tags/*`
  (`ch01-s02` to `ch12-s09`) and 80 as unreachable objects (`ch12-s10` to `ch21-s10`, plus
  `v1.0.0`). `retag.sh` rebuilds all 175 tags **byte-identical** to them. This was checked with
  `git hash-object`, and on a scratch mirror clone: 175/175 identical.
- **ch21-s10 is not missing.** By design it is on branch `upgrade/akka-1.6`, one commit on top of
  `ch21-s09` (book 21.10, Appendix C, front matter). The GA version of that commit is the branch
  tip, `26603b9`, whose parent is main's tip, `a55fa7b`. The tag should point there.
- **Live symptom today.** `git describe --tags --match 'v*' main` fails: no `v` tag is reachable from
  `main`, so on a fresh clone MinVer gives `0.0.0-alpha.0.<height>` instead of the book's
  `1.0.1-alpha.0.2` (21.9). `tools/verify-tags.sh` would build and test the pre-GA code.

## 2. What happened: reflog and backups

| When (MST) | `main` | Event | Backup refs holding that state |
|---|---|---|---|
| 11-04 20:55 to 11-05 18:54 | `82baae1` | Original authoring. `ch21-s10` (`f9ed698`) on `upgrade/akka-1.6`, created from `ch21-s09` | `pre-cleanup` (+ `editorial/cleanup/sample-before-cleanup.bundle`) |
| 11-05 22:26 | `9a203cb` | Cleanup rewrite; all tags re-pointed with `git mktag` | `pre-repair` |
| 11-06 04:34 / 06:00 | `19ddc21` → `3566d59` | Repair pass; tags re-pointed; **pushed to origin with tags** | `remote-before-ga` (= origin's state), `pre-ga` |
| 11-16 16:51 | (main unchanged) | `upgrade/akka-1.6` amended (`f327ccf`, adds `ClosedHierarchyTests`); `ch21-s10` re-tagged locally. **Not pushed** | `pre-ga` has `ch21-s10` → `f327ccf`; `remote-before-ga` has `7946730` |
| 12-03 21:41 | `0eda740` | GA pass 1 (rewrites everything after `ch01-s06`); tags re-pointed | `ga-pass1` (snapshot after pass 1) |
| 12-03 22:52 | `39848a1` | GA pass 2 (rewrites from `ch11-s06`: the 1.5.75 `PersistAll` comment); tags re-pointed | `ga-pass2` (snapshot after pass 2) |
| 12-03 23:12 | `a55fa7b` | GA pass 3 (rewrites from `ch12-s10`: PostgreSQL 19 image); tags re-pointed (objects now unreachable) | none: only `refs/heads/*` |
| 12-04 00:34 | | `git gc` (cruft pack). The pass-3 tag objects are in the main pack, so they were still referenced then | |
| 12-04 16:02 | | `packed-refs` and `refs/tags/` rewritten. Local tags become origin's (11-06) tags | |
| 12-04 16:07 | | Branches force-pushed (GitHub `pushed_at`); tag fetch (`FETCH_HEAD` lists every tag) | |

Each backup set is self-consistent: in every backup, 174 of 175 tags are ancestors of that
backup's `main`, and the 175th is `ch21-s10` on its `upgrade` branch. Only the live `refs/tags` set
is out of step with its branches. The comparison of `refs/tags` with the backup tag sets (tag objects that
differ): `remote-before-ga` 0, `pre-ga` 1 (`ch21-s10`), `pre-repair` 91, `ga-pass1`/`ga-pass2`/`pre-cleanup` 171.

## 3. Mapping: tag → current commit → main's equivalent

Method: each tag's commit subject is matched against main's first-parent subjects (176
commits, all unique). `ch21-s10`'s subject exists only at the tip of `upgrade/akka-1.6`. Checks:

- Main's subject list is identical, in order, to the pre-GA main's: same 176 commits.
- The matched positions rise strictly in book order.
- Every pass-3 tag object points at exactly this mapping (0 of 175 differ).

Results:

- **175 tags. 4 identical trees** (`ch01-s02`, `-s03`, `-s04`, `-s06`, same commits). **171 differ.**
- **`ch21-s09` exists on main.** It is main's tip, `a55fa7b` "docs: Chapter 21 in the tag index"
  (the tag now points at the old tip, `3566d59`). `v1.0.0` → `0aa829a` = `main~2`.
- **`ch21-s10`** → `26603b9`, the tip of `upgrade/akka-1.6`, whose parent is `a55fa7b`. Its content is
  not folded into any main commit, and should not be: the book says main stays on Akka.NET 1.5.76.
  Compared with the tagged `7946730`, it adds the GA bumps and the 11-16 amendment
  (`ClosedHierarchyTests`, the `ChargerCommands.cs` changes, the "three lines" text in
  `docs/upgrade-akka-1.6.md`).
- **Main contains nothing the tags lack.** The only untagged commits on main are `50fc3ca` (feat:
  idle fee cap) and `4591cf5` (chore(deploy)), untagged in the old history too.
- **Side branches are consistent with main.** Each `wrong/*` and `alt/*` branch is one commit on
  top of main's equivalent of its base tag, and `upgrade/akka-1.6` is one commit on `a55fa7b`. With
  today's tags, `git diff ch10-s02 wrong/ch10-s02-union-on-the-wire` would mix in the whole GA diff.

Diff classes (tagged commit → main equivalent). P = version pins (`global.json`,
`Directory.Packages.props`, lock files). D = docs and READMEs. C = comment-only edits in `.cs` or
`.csproj` files (version numbers in XML docs, the `PersistAll` rejection comment in `DeciderActor`, the
`EXTEXP0001` comment in `TallyPayExtensions`). I = PostgreSQL container image 17 → 19
(`postgres:19-alpine`, `WithImageTag("19")`). A = AppHost moved to Aspire 17: `Microsoft.NET.Sdk`,
`AddDotnetProject(...)`, no `ProjectReference`s. X = other code.

| Tags | Count | Class | Character |
|---|---|---|---|
| `ch01-s02`..`ch01-s06` | 4 | identical | — |
| `ch01-s07`..`ch11-s04` | 79 | P+D | version bumps only (SDK GA, Akka 1.5.76, CsCheck 5.0.2, …) plus README/house-style version text |
| `ch11-s06`..`ch12-s09` | 12 | P+D+C | the same, plus comment-only code edits; no compiled-code change |
| `ch12-s10` | 1 | P+D+C+A | **real code change**: AppHost on Aspire 17 |
| `ch12-s11`..`ch21-s09`, `v1.0.0` | 78 | P+D+C+I+A | **real code change**: AppHost and the PostgreSQL 19 image in fixtures and tests |
| `ch21-s10` | 1 | P+D+C+I+A+X | as above, plus the 11-16 `learn/Ch21.SerializationV2.Tests` changes |

So 92 tags differ only in pins, docs and comments, and 79 carry real code changes. At `ch21-s08` the
whole diff is 82 files, +7040/−6737, mostly lock files.

Full table (old = what the tag points at now):

| # | Tag | Tagged commit now (old) | Main-history equivalent | Same tree | Diff class |
|---|---|---|---|---|---|
| 1 | `ch01-s02` | `0b59905` | `0b59905` | yes | identical |
| 2 | `ch01-s03` | `c82dc92` | `c82dc92` | yes | identical |
| 3 | `ch01-s04` | `2eb28fc` | `2eb28fc` | yes | identical |
| 4 | `ch01-s06` | `a02fe3f` | `a02fe3f` | yes | identical |
| 5 | `ch01-s07` | `1def2a0` | `3a1f8c7` | no | P+D |
| 6 | `ch02-s01` | `f33a21b` | `d2a3959` | no | P+D |
| 7 | `ch02-s02` | `84d5baf` | `7a3039e` | no | P+D |
| 8 | `ch02-s03` | `ffe5556` | `bd8147a` | no | P+D |
| 9 | `ch02-s04` | `52c2dc8` | `e7ad371` | no | P+D |
| 10 | `ch02-s05` | `bb02825` | `87b5d05` | no | P+D |
| 11 | `ch02-s06` | `2ac47c5` | `cefe82e` | no | P+D |
| 12 | `ch02-s07` | `4f101a7` | `3e37844` | no | P+D |
| 13 | `ch02-s08` | `0a72cb9` | `d283238` | no | P+D |
| 14 | `ch02-s09` | `8c98d14` | `8fabc41` | no | P+D |
| 15 | `ch03-s01` | `b5887fb` | `3069b2e` | no | P+D |
| 16 | `ch03-s02` | `517269b` | `ab48322` | no | P+D |
| 17 | `ch03-s03` | `f6918dc` | `548a768` | no | P+D |
| 18 | `ch03-s04` | `183f7e6` | `e424a65` | no | P+D |
| 19 | `ch03-s05` | `9091478` | `268eb3f` | no | P+D |
| 20 | `ch03-s06` | `c5e7eb7` | `46ab478` | no | P+D |
| 21 | `ch03-s07` | `a2b6c7a` | `592876f` | no | P+D |
| 22 | `ch03-s08` | `8642214` | `51c1ade` | no | P+D |
| 23 | `ch03-s09` | `4638e7c` | `6d656ae` | no | P+D |
| 24 | `ch04-s01` | `e856848` | `360fe1b` | no | P+D |
| 25 | `ch04-s02` | `5e29b45` | `f361f59` | no | P+D |
| 26 | `ch04-s03` | `8914457` | `bf13299` | no | P+D |
| 27 | `ch04-s04` | `f7a25ca` | `a66dce1` | no | P+D |
| 28 | `ch04-s05` | `892a22c` | `06e7169` | no | P+D |
| 29 | `ch04-s06` | `71cbeb1` | `f4349f9` | no | P+D |
| 30 | `ch04-s07` | `5471f13` | `8f1fb60` | no | P+D |
| 31 | `ch04-s08` | `3f37518` | `eded677` | no | P+D |
| 32 | `ch05-s01` | `0eac228` | `d56bdc9` | no | P+D |
| 33 | `ch05-s02` | `5fc67e2` | `0ce6da3` | no | P+D |
| 34 | `ch05-s03` | `610b99f` | `b40ee4d` | no | P+D |
| 35 | `ch05-s04` | `2ba263a` | `ebd6534` | no | P+D |
| 36 | `ch05-s05` | `886d6d0` | `5add4c4` | no | P+D |
| 37 | `ch05-s06` | `185de35` | `45401bb` | no | P+D |
| 38 | `ch05-s07` | `d8d6aa9` | `4a596a2` | no | P+D |
| 39 | `ch05-s08` | `b6b37d8` | `b64e010` | no | P+D |
| 40 | `ch05-s09` | `0af0e3f` | `9c7658d` | no | P+D |
| 41 | `ch06-s01` | `1620804` | `76ccbac` | no | P+D |
| 42 | `ch06-s02` | `c6949bc` | `19bf830` | no | P+D |
| 43 | `ch06-s03` | `80315d1` | `9743c0a` | no | P+D |
| 44 | `ch06-s04` | `48cca0e` | `74f0848` | no | P+D |
| 45 | `ch06-s05` | `bce0578` | `870b5e4` | no | P+D |
| 46 | `ch06-s06` | `f5a4930` | `821c29e` | no | P+D |
| 47 | `ch06-s07` | `1f616d1` | `5aa19f4` | no | P+D |
| 48 | `ch06-s08` | `bc105d7` | `7b66dce` | no | P+D |
| 49 | `ch07-s01` | `38c5814` | `90658d5` | no | P+D |
| 50 | `ch07-s02` | `43d789a` | `5389dd4` | no | P+D |
| 51 | `ch07-s03` | `1e9f9f1` | `de37702` | no | P+D |
| 52 | `ch07-s04` | `8bfd575` | `a996ccd` | no | P+D |
| 53 | `ch07-s05` | `d5564bf` | `344cb2c` | no | P+D |
| 54 | `ch07-s06` | `3ec8018` | `1522e3b` | no | P+D |
| 55 | `ch07-s07` | `bd745a9` | `67cd192` | no | P+D |
| 56 | `ch07-s08` | `45a0724` | `6a45ee2` | no | P+D |
| 57 | `ch08-s01` | `02444d8` | `f467a7e` | no | P+D |
| 58 | `ch08-s02` | `df5b6b4` | `40a26c6` | no | P+D |
| 59 | `ch08-s03` | `ad5ada2` | `d02f1f7` | no | P+D |
| 60 | `ch08-s04` | `2fcba84` | `8f90fe8` | no | P+D |
| 61 | `ch08-s05` | `321a6fe` | `cc35453` | no | P+D |
| 62 | `ch08-s06` | `f8e36f8` | `ca6ee2f` | no | P+D |
| 63 | `ch08-s07` | `90a9ce8` | `4a7d0b8` | no | P+D |
| 64 | `ch09-s01` | `e43bbac` | `3eeb5c7` | no | P+D |
| 65 | `ch09-s02` | `c1582c7` | `039db00` | no | P+D |
| 66 | `ch09-s03` | `7cda268` | `bb5c4f3` | no | P+D |
| 67 | `ch09-s04` | `a656962` | `f1a36fe` | no | P+D |
| 68 | `ch09-s05` | `c7d98b9` | `293f99b` | no | P+D |
| 69 | `ch09-s06` | `c375261` | `423aea7` | no | P+D |
| 70 | `ch10-s01` | `9010153` | `7a43573` | no | P+D |
| 71 | `ch10-s02` | `ab745f4` | `f7383e6` | no | P+D |
| 72 | `ch10-s03` | `e2e762c` | `d021f9f` | no | P+D |
| 73 | `ch10-s04` | `1a88f2e` | `711511a` | no | P+D |
| 74 | `ch10-s05` | `a9300ed` | `ec04dfe` | no | P+D |
| 75 | `ch10-s06` | `34e61ca` | `8b260d4` | no | P+D |
| 76 | `ch10-s07` | `7323cf5` | `b8e3639` | no | P+D |
| 77 | `ch10-s08` | `7de3dab` | `ed26cf3` | no | P+D |
| 78 | `ch10-s09` | `e34f78c` | `86ab394` | no | P+D |
| 79 | `ch10-s10` | `eb6d3de` | `0d527ac` | no | P+D |
| 80 | `ch11-s01` | `e88319b` | `5609542` | no | P+D |
| 81 | `ch11-s02` | `9923264` | `516b011` | no | P+D |
| 82 | `ch11-s03` | `6bc7dec` | `32e54c2` | no | P+D |
| 83 | `ch11-s04` | `d478abc` | `7fe54d1` | no | P+D |
| 84 | `ch11-s06` | `ff166a4` | `e4e11d4` | no | P+D+C |
| 85 | `ch11-s07` | `e763a46` | `f574578` | no | P+D+C |
| 86 | `ch11-s08` | `acf306d` | `9d81f5c` | no | P+D+C |
| 87 | `ch12-s01` | `2976aa6` | `2c30266` | no | P+D+C |
| 88 | `ch12-s02` | `1b00501` | `c38679e` | no | P+D+C |
| 89 | `ch12-s03` | `53bd060` | `3a4e23f` | no | P+D+C |
| 90 | `ch12-s04` | `b2a7c5e` | `8ed32f7` | no | P+D+C |
| 91 | `ch12-s05` | `ce92467` | `74ab209` | no | P+D+C |
| 92 | `ch12-s06` | `beab219` | `3711316` | no | P+D+C |
| 93 | `ch12-s07` | `a1e281f` | `ee3d267` | no | P+D+C |
| 94 | `ch12-s08` | `68bd774` | `e15e1d2` | no | P+D+C |
| 95 | `ch12-s09` | `f8b364f` | `70b786b` | no | P+D+C |
| 96 | `ch12-s10` | `2c77be9` | `50dc889` | no | P+D+C+A |
| 97 | `ch12-s11` | `e7e8494` | `3828ecd` | no | P+D+C+I+A |
| 98 | `ch13-s02` | `b927a39` | `c57a8af` | no | P+D+C+I+A |
| 99 | `ch13-s03` | `24d1bd8` | `16969ba` | no | P+D+C+I+A |
| 100 | `ch13-s04` | `8a4c206` | `48a5aeb` | no | P+D+C+I+A |
| 101 | `ch13-s05` | `2f8dfc8` | `7accfe2` | no | P+D+C+I+A |
| 102 | `ch13-s06` | `a429969` | `12db98f` | no | P+D+C+I+A |
| 103 | `ch13-s07` | `f54d6bd` | `1488b28` | no | P+D+C+I+A |
| 104 | `ch13-s08` | `d46cd6c` | `a3a8530` | no | P+D+C+I+A |
| 105 | `ch14-s01` | `5c77bfc` | `f3c9123` | no | P+D+C+I+A |
| 106 | `ch14-s02` | `acba222` | `90a9ee2` | no | P+D+C+I+A |
| 107 | `ch14-s03` | `ec60862` | `7ae6a7c` | no | P+D+C+I+A |
| 108 | `ch14-s04` | `6b84dc7` | `89a6168` | no | P+D+C+I+A |
| 109 | `ch14-s05` | `2cc523e` | `04feafe` | no | P+D+C+I+A |
| 110 | `ch14-s06` | `f14eba0` | `64024f4` | no | P+D+C+I+A |
| 111 | `ch14-s07` | `2ba0cb3` | `258bb48` | no | P+D+C+I+A |
| 112 | `ch15-s01` | `b374358` | `b2b6ec1` | no | P+D+C+I+A |
| 113 | `ch15-s02` | `7b816dc` | `b0ac035` | no | P+D+C+I+A |
| 114 | `ch15-s03` | `6314c24` | `a4d3d07` | no | P+D+C+I+A |
| 115 | `ch15-s04` | `08f514e` | `1e9adad` | no | P+D+C+I+A |
| 116 | `ch15-s05` | `fc3cf04` | `6092285` | no | P+D+C+I+A |
| 117 | `ch15-s06` | `070869d` | `d231e9f` | no | P+D+C+I+A |
| 118 | `ch15-s07` | `92301b2` | `279f610` | no | P+D+C+I+A |
| 119 | `ch16-s01` | `21f13a1` | `5472138` | no | P+D+C+I+A |
| 120 | `ch16-s02` | `eff0305` | `079cdff` | no | P+D+C+I+A |
| 121 | `ch16-s03` | `fe91954` | `8cfbacc` | no | P+D+C+I+A |
| 122 | `ch16-s04` | `cd57435` | `f477b25` | no | P+D+C+I+A |
| 123 | `ch16-s05` | `f56243b` | `738fb07` | no | P+D+C+I+A |
| 124 | `ch16-s06` | `033b562` | `e74b8dc` | no | P+D+C+I+A |
| 125 | `ch16-s07` | `18abde8` | `51ad383` | no | P+D+C+I+A |
| 126 | `ch16-s08` | `1415da2` | `1cf5b49` | no | P+D+C+I+A |
| 127 | `ch16-s09` | `c0dcbd1` | `fd7a814` | no | P+D+C+I+A |
| 128 | `ch16-s10` | `8574a00` | `8aa1afa` | no | P+D+C+I+A |
| 129 | `ch17-s01` | `440c670` | `eade96e` | no | P+D+C+I+A |
| 130 | `ch17-s02` | `5a0b3fa` | `b00b129` | no | P+D+C+I+A |
| 131 | `ch17-s03` | `27f03a0` | `a558988` | no | P+D+C+I+A |
| 132 | `ch17-s04` | `e9e9b10` | `e6f104b` | no | P+D+C+I+A |
| 133 | `ch17-s05` | `a4c4d5e` | `83d200c` | no | P+D+C+I+A |
| 134 | `ch17-s06` | `4cda631` | `8de39c5` | no | P+D+C+I+A |
| 135 | `ch17-s07` | `1c2ea28` | `036113d` | no | P+D+C+I+A |
| 136 | `ch17-s08` | `841b072` | `4a1f566` | no | P+D+C+I+A |
| 137 | `ch17-s09` | `b15e5bb` | `2395daa` | no | P+D+C+I+A |
| 138 | `ch18-s01` | `8e9b400` | `15a1eec` | no | P+D+C+I+A |
| 139 | `ch18-s02` | `7f68b5f` | `7b12e02` | no | P+D+C+I+A |
| 140 | `ch18-s03` | `256e8cb` | `63c84ad` | no | P+D+C+I+A |
| 141 | `ch18-s04` | `02ace70` | `75ee12f` | no | P+D+C+I+A |
| 142 | `ch18-s05` | `d98e837` | `11f74e1` | no | P+D+C+I+A |
| 143 | `ch18-s06` | `6b591bc` | `163c325` | no | P+D+C+I+A |
| 144 | `ch18-s07` | `2c314bb` | `4470ed7` | no | P+D+C+I+A |
| 145 | `ch18-s08` | `f1a153f` | `995b817` | no | P+D+C+I+A |
| 146 | `ch18-s09` | `92c220a` | `8ff5979` | no | P+D+C+I+A |
| 147 | `ch19-s01` | `1346c37` | `888dd44` | no | P+D+C+I+A |
| 148 | `ch19-s02` | `cf86292` | `aeb41a2` | no | P+D+C+I+A |
| 149 | `ch19-s03` | `c094738` | `62f3f55` | no | P+D+C+I+A |
| 150 | `ch19-s04` | `6750e26` | `20f6ce6` | no | P+D+C+I+A |
| 151 | `ch19-s05` | `6654e5c` | `c5dbd06` | no | P+D+C+I+A |
| 152 | `ch19-s06` | `c2bbbc5` | `edf396d` | no | P+D+C+I+A |
| 153 | `ch19-s07` | `ff6a0a1` | `638ef50` | no | P+D+C+I+A |
| 154 | `ch19-s08` | `204b389` | `f0dd5e9` | no | P+D+C+I+A |
| 155 | `ch20-s01` | `8c705f1` | `432bbee` | no | P+D+C+I+A |
| 156 | `ch20-s02` | `7c68c37` | `7c64e03` | no | P+D+C+I+A |
| 157 | `ch20-s03` | `935d64b` | `16d43e6` | no | P+D+C+I+A |
| 158 | `ch20-s04` | `75b4a71` | `9942319` | no | P+D+C+I+A |
| 159 | `ch20-s05` | `fdbc877` | `9255917` | no | P+D+C+I+A |
| 160 | `ch20-s06` | `b981bb9` | `6dfda6c` | no | P+D+C+I+A |
| 161 | `ch20-s07` | `aa9ea4f` | `f3e66b8` | no | P+D+C+I+A |
| 162 | `ch20-s08` | `f20a5b7` | `6dfb6fb` | no | P+D+C+I+A |
| 163 | `ch20-s09` | `51c9e60` | `e1a6894` | no | P+D+C+I+A |
| 164 | `ch20-s10` | `45ac91e` | `5c096fa` | no | P+D+C+I+A |
| 165 | `ch21-s01` | `7b7aff2` | `b43acce` | no | P+D+C+I+A |
| 166 | `ch21-s02` | `438b80e` | `43a539a` | no | P+D+C+I+A |
| 167 | `ch21-s03` | `a8d7f9c` | `6cd7e2a` | no | P+D+C+I+A |
| 168 | `ch21-s04` | `f338a1c` | `5ac7108` | no | P+D+C+I+A |
| 169 | `ch21-s05` | `2a04489` | `8056442` | no | P+D+C+I+A |
| 170 | `ch21-s06` | `ac4d013` | `8932cc9` | no | P+D+C+I+A |
| 171 | `ch21-s07` | `74ccaf6` | `5ee2451` | no | P+D+C+I+A |
| 172 | `ch21-s08` | `a6c2df3` | `2fe19ef` | no | P+D+C+I+A |
| 173 | `v1.0.0` | `b7859b9` | `0aa829a` | no | P+D+C+I+A |
| 174 | `ch21-s09` | `3566d59` | `a55fa7b` | no | P+D+C+I+A |
| 175 | `ch21-s10` | `7946730` | `26603b9` (`upgrade/akka-1.6`) | no | P+D+C+I+A+X |

## 4. Does the book quote main or the tags?

**Main.** A checker (Appendix A) reads every fenced block in `book/*.md` with a `File: … @ ref`
header (`//`, `#`, `--`, `<!-- -->`, or the italic `*File: … @ …*` line above a JSON fence). It
drops the header and the elision lines (`// ...`, `# ...`, `<!-- ... -->`, `-- ...`) and strips
each line. It then requires every run between elisions to appear contiguously, in order, in (a) the
file at the current tag and (b) the file at main's equivalent commit.

- 488 headed blocks. 61 use the interlude refs `int-a`..`int-f` (not git tags; skipped). **427
  name a `ch` tag.**
- **both: 420** (in 410 of these the file is byte-identical at a and b), **b-only (main): 7**,
  **a-only (tags): 0**, **neither: 0**.

The 7 main-only listings:

| Book location | File | Tag |
|---|---|---|
| `ch01-why-ddd-and-actors.md:377` | `global.json` | `ch01-s07` |
| `ch01-why-ddd-and-actors.md:421` | `Directory.Packages.props` | `ch01-s07` |
| `ch12-cluster-sharding-and-application-services.md:952` | `src/Ohmline.AppHost/AppHost.cs` | `ch12-s10` |
| `ch12-cluster-sharding-and-application-services.md:1059` | `tests/Ohmline.IntegrationTests/PostgresFixture.cs` | `ch12-s11` |
| `ch16-integrating-bounded-contexts.md:441` | `src/Billing/Ohmline.Billing/TallyPay/TallyPayExtensions.cs` | `ch16-s04` |
| `ch20-events-are-forever.md:728` | `src/Ohmline.AppHost/AppHost.cs` | `ch20-s08` |
| `ch21-releasing-and-running-the-cluster.md:1021` | `learn/Ch21.SerializationV2.Tests/ChargerCommands.cs` | `ch21-s10` |

Other evidence that the book follows main:

- 21.9 quotes `git log --format='%h %s' ch21-s08..ch21-s09` as
  `a55fa7b`/`4591cf5`/`0aa829a`/`50fc3ca`. These are main's hashes. With today's tags, the command
  prints the pre-GA hashes.
- 21.10 quotes `git diff ch21-s09 ch21-s10 --stat` as `12 files changed, 447 insertions(+), 4
  deletions(-)` without lock files and `52 files changed, 6110 …, 4293 …` with them. Main/upgrade
  give exactly that. Today's tags give `9 files changed, 308 insertions(+), 1 deletion(-)` and
  `49 files changed, 5971 …, 4290 …`. (The 21.9 total `20 files changed, 109 (+), 25 (−)` is the
  same on both histories.)
- Appendix A reads versions "at `ch21-s09`" (SDK 11.0.100, Akka 1.5.76). That is only true of main.

## 5. `tools/verify-tags.sh` against main's equivalents

The script lists tags with `git tag --list` and checks each one out in a temporary worktree. So
it verifies whatever the tags point at. **Today that is the pre-GA code**: RC3 SDK pins with
`allowPrerelease: true` and `rollForward: latestFeature`, so it would quietly roll onto the GA SDK
while testing the old package pins and the Aspire 13.6.4 AppHost. Any "re-verified every tag"
claim made with it after 12-04 16:02 is about the wrong commits. Once the tags are re-pointed, it
covers the 173 main commits plus `ch21-s10` on the upgrade branch, unchanged.

Spot checks of main's equivalents, without a worktree: `git archive <commit> | tar -x` into the
scratchpad, a throwaway `git init` plus one commit there (so MinVer has a repo and leftovers can be
detected), then the script's three steps. Host: jfw16f, SDK 11.0.100, rootless Podman,
`maui-android` 11.0.100.

| Equivalent of | Commit | `build -warnaserror` | `dotnet test` | mobile `-warnaserror` | leftovers |
|---|---|---|---|---|---|
| `ch02-s01` | `d2a3959` | 0 warnings, 0 errors | 3/3 passed | (no `mobile/`) | none |
| `ch21-s08` | `2fe19ef` | 0 warnings, 0 errors | **2,661/2,661** passed, 0 skipped (Testcontainers on Podman; 124 s) | 0 errors | none |

Both totals match the book and `editorial/progress.md` (ch02-s01 = 3, ch21-s08 = 2,661). Caveat:
the throwaway repo has no `v` tag, so MinVer computed `0.0.0-alpha.0.1` there. No test depends on
it. In the same tree, after tagging `v1.0.0` two commits back,
`dotnet msbuild src/Ohmline.Node/Ohmline.Node.csproj -restore -target:MinVer -getProperty:MinVerVersion`
printed `1.0.1-alpha.0.2`. `retag.sh verify` uses that same probe.

## 6. ch21-s10: options

1. **Re-point it to `upgrade/akka-1.6` (`26603b9`). Recommended, and what `retag.sh` does.** This is
   the book's design: 21.10, Appendix C ("`ch21-s10` is on branch `upgrade/akka-1.6`, not on
   `main`"), the front-matter branch table, and the tag index ("173 on `main` and `ch21-s10` on
   branch `upgrade/akka-1.6`"). The GA version of the commit already exists, is pushed, sits
   directly on `ch21-s09`, and matches the book's 21.10 listings and `--stat` totals.
2. Recreate the commit on main. This contradicts the book: main would move to Akka.NET 1.6.0-beta5,
   so Appendix A, the "main stays on 1.5.76" text, the tag index and MinVer's height at `ch21-s09`
   would all change. Not recommended.
3. Drop the tag and the section reference. This loses a finished, verified section and needs edits
   to 21.10, Chapter 3's version note, Appendix A/C and the front matter. Not recommended.

## 7. Repair plan

`editorial/code-notes/retag.sh` runs in stages. Run `plan`, `apply` and `verify` first. Only
`push` touches origin.

```bash
cd ~/code/ddd-actors-dotnet
bash editorial/code-notes/retag.sh plan     # read-only: 171 of 175 tags would move
bash editorial/code-notes/retag.sh apply    # backs up refs/tags to refs/backup/pre-retag/tags/*,
                                            # then moves all 175 local tags in one atomic update
bash editorial/code-notes/retag.sh verify   # read-only checks (below), incl. MinVer at HEAD
# optional, long: (cd sample && tools/verify-tags.sh)      # every tag, now on the GA code
bash editorial/code-notes/retag.sh push     # DESTRUCTIVE: git push --atomic --force origin 'refs/tags/*'
                                            # (asks you to type "force-push tags")
# if needed: bash editorial/code-notes/retag.sh undo        # local tags back from the backup
```

- **apply** refuses to run unless `main` = `a55fa7b` = `origin/main`, `upgrade/akka-1.6` = `26603b9`
  with parent `a55fa7b`, and there are exactly 175 book tags. It aborts on any unmatched or
  ambiguous subject, or a book-order violation. Each new tag is the old tag object with only its
  `object` line changed, written with `git mktag`, so name, message, tagger and date are kept.
  Bodies come from `refs/backup/pre-ga/tags/*`. These equal today's bodies except `ch21-s10`, whose
  tagger date there is the 11-16 re-tag. The output equals the pass-3 tags (tested on a scratch
  mirror clone: 175/175 byte-identical). Re-running it is a no-op.
- **verify** checks:
  - every tag is annotated;
  - 174 tags are ancestors of `main`, `git tag --merged main` lists 173 `ch` tags, and `ch21-s10` is
    the upgrade tip with parent `ch21-s09`;
  - `v1.0.0` = `main~2`, `ch21-s09` = the main tip, and `git describe --tags --match 'v*' main` =
    `v1.0.0-2-ga55fa7b`;
  - tag bodies are unchanged apart from the `object` line;
  - each `wrong/`/`alt/` branch is one commit on its base tag;
  - the 21.9 `git log` hashes and the 21.10 `--stat` total match;
  - MinVer at HEAD is `1.0.1-alpha.0.2` (needs HEAD = `main`; writes only the git-ignored `obj/`;
    `SKIP_MINVER=1` skips it).

  On the scratch mirror every check passed, and `undo` restored the original tags exactly.
- **push** is the only destructive step. It replaces the 175 tags on
  `github.com/snow-jallen/ddd-actors-dotnet-sample` (public, 0 forks, no releases). The workflows
  trigger only on pushes to `main` and on PRs, so pushing tags starts no CI. Afterwards it checks
  that `git ls-remote --tags origin` equals the local tags.
- **Before you push, keep the old tags recoverable.** They stay in
  `refs/backup/pre-retag/tags/*` (and the identical `refs/backup/remote-before-ga/tags/*`) and
  in `editorial/cleanup/sample-before-ga.bundle`. Do not run `git gc --prune=now` before `apply`.
  It would do no harm, because `apply` recreates the objects, but there is no reason to.
- **Clean-up, later:** once satisfied, delete the local backups with
  `git -C sample for-each-ref --format='delete %(refname)' refs/backup | git -C sample update-ref --stdin`.
  Never push `refs/backup/*`.

### Consequences for existing clones

- Anyone who cloned or fetched before the push has the old tags. A plain `git fetch` will **not**
  update them. Git 2.20+ rejects each one with `! [rejected] chNN-sMM -> chNN-sMM (would clobber
  existing tag)`. Fix: `git fetch --tags --force origin`, or a fresh clone. Their branches are
  already GA (pushed 12-04), so today such a clone has GA `main` with pre-GA tags. That is this bug.
- Students have not cloned yet (the course starts 2027-01-06), so pushing before then affects only
  your own clones (for example on the Mac mini) and any CI caches. Run the fetch line above in each.
- GitHub's "Download ZIP" of a tag, and any links to old tag commits, will show the GA code after the push. The
  old commits stay reachable on GitHub only until its own gc.
- The errata entry "publishing needs `git push --force` … and `git push --force --tags`" is half
  done. After the push, update it (and `ga-update-brief.md` line 7, "Nothing has been pushed yet").

## Appendix A: the book-listing checker

Run as `python3 -I bookcheck.py <book dir> <sample> <map.json> <out.json>`. `map.json` holds rows of
`{tag, old, new}`, built by matching subjects as in section 3. This is the version used for section 4.

```python
"""For each fenced block in book/*.md with a File: header naming a chNN-sMM tag (or v1.0.0),
compare it with the file at (a) the current tag and (b) main's equivalent commit (map.json).
Match rule (style guide 6.4): drop the header and elision lines, strip each line, drop blanks;
STRICT = each run between elisions appears contiguously and in order; LOOSE = lines are an
ordered subsequence. Reports per block: a/b strict results."""
import re, sys, json, glob, subprocess, collections, os
BOOK, REPO, MAP, OUT = sys.argv[1:5]
m = json.load(open(MAP))
eq = {r['tag']: r['new'] for r in m['rows']}
cur = {r['tag']: r['old'] for r in m['rows']}
HDR = re.compile(r'^\s*(?://|#|--|<!--)\s*File:\s*(\S+)\s*@\s*(\S+?)\s*(?:-->)?\s*$')
ITAL = re.compile(r'^\*File:\s*(\S+)\s*@\s*(\S+?)\*\s*$')
ELIDE = re.compile(r'^\s*(//|#|--)?\s*\.\.\.\s*$|^\s*<!--\s*\.\.\.\s*-->\s*$')
TAG = re.compile(r'^(ch\d\d-s\d\d|v1\.0\.0)$')
cache = {}
def show(commit, path):
    k = (commit, path)
    if k not in cache:
        p = subprocess.run(['git','-C',REPO,'show',f'{commit}:{path}'],capture_output=True)
        cache[k] = p.stdout.decode('utf-8','replace') if p.returncode == 0 else None
    return cache[k]
def segments(lines):
    segs, curseg = [], []
    for l in lines:
        if ELIDE.match(l):
            if curseg: segs.append(curseg); curseg = []
        elif l.strip(): curseg.append(l.strip())
    if curseg: segs.append(curseg)
    return segs
def strict(segs, text):
    f = [l.strip() for l in text.splitlines() if l.strip()]
    pos = 0
    for s in segs:
        n = len(s); found = -1
        for i in range(pos, len(f)-n+1):
            if f[i:i+n] == s: found = i; break
        if found < 0: return False
        pos = found + n
    return True
def loose(segs, text):
    f = iter(l.strip() for l in text.splitlines() if l.strip())
    return all(any(x == y for y in f) for s in segs for x in s)
blocks = []
for md in sorted(glob.glob(os.path.join(BOOK, '*.md'))):
    L = open(md, encoding='utf-8').read().splitlines()
    i = 0
    while i < len(L):
        if L[i].startswith('```') and len(L[i].strip()) > 3:
            j = i + 1
            while j < len(L) and not L[j].startswith('```'): j += 1
            body = L[i+1:j]; hdr = None
            if body and HDR.match(body[0]): hdr = HDR.match(body[0]).groups(); body = body[1:]
            else:
                k = i - 1
                while k >= 0 and not L[k].strip(): k -= 1
                if k >= 0 and ITAL.match(L[k].strip()): hdr = ITAL.match(L[k].strip()).groups()
            if hdr: blocks.append((os.path.basename(md), i+1, hdr[0], hdr[1], body))
            i = j + 1
        else: i += 1
res = collections.Counter(); rows = []
other_refs = collections.Counter()
for md, line, path, ref, body in blocks:
    if not TAG.match(ref): other_refs[ref] += 1; continue
    segs = segments(body)
    ta, tb = show(cur[ref], path), show(eq[ref], path)
    a = ta is not None and strict(segs, ta); b = tb is not None and strict(segs, tb)
    la = ta is not None and loose(segs, ta); lb = tb is not None and loose(segs, tb)
    cls = 'both' if a and b else 'a-only' if a else 'b-only' if b else 'neither'
    res[cls] += 1
    rows.append(dict(md=md, line=line, path=path, ref=ref, cls=cls, loose_a=la, loose_b=lb,
                     missing_a=ta is None, missing_b=tb is None, same_file=(ta == tb)))
json.dump(rows, open(OUT, 'w'), indent=1)
print('blocks with File: header:', len(blocks), ' with ch/v tag:', sum(res.values()))
print('non-tag refs:', dict(other_refs))
print(dict(res))
print('of which file identical at a and b:', sum(r['same_file'] for r in rows))
for r in rows:
    if r['cls'] in ('neither', 'a-only'):
        print(f"{r['cls']:8} {r['md']}:{r['line']} {r['path']} @ {r['ref']} loose_a={r['loose_a']} loose_b={r['loose_b']} miss_a={r['missing_a']} miss_b={r['missing_b']}")
```
