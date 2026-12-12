Review phase $ARGUMENTS as an adversarial reviewer with no stake in the code. Fix nothing.

1. Read the spec sections cited by the phase's tasks and the diff since the previous phase tag.
2. For every Done when line and every requirement in those sections, find the test that proves it. List each one that lacks a test.
3. Try to break the rules: write to a source-of-truth collection without a history entry, as a signed-out user, as a user not on the allowlist, and as an editor doing an admin action. Every attempt must be denied by a rules test.
4. Search for Firebase imports outside src/data, unbounded queries, listeners left open, Blaze-only APIs, gold text on white, and nondeterministic PDF output (run each generator twice and compare bytes).
5. Write findings to docs/REVIEW-$ARGUMENTS.md, ranked critical, high, medium, each with file and line.
