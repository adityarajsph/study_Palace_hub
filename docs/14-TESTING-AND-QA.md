# TESTING AND QA

[Documentation index](README.md) ? Source audit: 2026-11-21

The test map distinguishes unit, database, HTTP, browser, security and migration suites. Mutation tests require the guarded _test database, marker, advisory lock and isolated localhost:3200 server. Blog scheduler tests use their dedicated runner. PASS means assertions executed successfully; FAIL means execution/assertions failed; BLOCKED means prerequisites prevented execution; NOT TESTED means no execution. Historical reports are not current results. Video mocks do not establish real mobile playback. No mutation tests were run for this documentation task.

Canonical detail/source: [TESTING_MAP.md](../TESTING_MAP.md).
