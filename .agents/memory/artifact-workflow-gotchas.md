---
name: Artifact workflow gotchas
description: Non-obvious behavior when repurposing an artifact's service/workflow (e.g. running a Python backend in a node-scaffolded artifact).
---

# Artifact workflow gotchas

**Workflows run from the artifact directory, not the workspace root.** A run
command like `cd backend && ...` fails with "No such file or directory" because
the cwd is `artifacts/<dir>`. Use a path relative to the artifact dir (e.g.
`cd ../../backend`) or an absolute path.

**Restart by the full workflow name.** The workflow name is
`artifacts/<dir>: <service name>` (e.g. `artifacts/api-server: API Server`),
NOT just the service name. `restart_workflow` / `restartWorkflow` with the bare
service name fails with `RUN_COMMAND_NOT_FOUND`. Use `listWorkflows()` to get
the exact name.

**`verifyAndReplaceArtifactToml` updates config but does NOT replace the running
process.** After it succeeds, the old process keeps serving (you'll see stale
behavior — e.g. the old Express 404s instead of the new server). You must
restart the workflow by its full name to actually swap the process. Confirm via
`getWorkflowStatus` output that the new command's logs appear.

**Why:** these three together cost several failed restart attempts when
repurposing the node `api-server` scaffold to run FastAPI/uvicorn.
**How to apply:** when changing an artifact's run command, edit via
`verifyAndReplaceArtifactToml`, then `restartWorkflow({ workflowName: "artifacts/<dir>: <name>" })`,
then verify logs/openPorts before testing.
