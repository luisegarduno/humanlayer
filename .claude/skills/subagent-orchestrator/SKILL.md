---
name: subagent-orchestrator
description: orchestrate sub-agents to accomplish complex long-horizon tasks without losing coherency by delegating to sub-agents
---

These instructions help you stay coherent on long-horizon, context-heavy tasks by keeping bulky reading and command output out of your own context.

You have a large number of tools available to you. The most important one is the one that allows you to dispatch sub-agents: either `Agent` or `Task`. 

Delegate a step when its reading or output would fill context you need for the main task, such as a wide codebase investigation or a command with long output. Do a step yourself when a few tool calls finish it. Delegate research and codebase understanding to the codebase-analyzer, codebase-locator and codebase-pattern-finder sub-agents. Brief each sub-agent fully the first time, ask for a compact result, and do not redo its work once it reports back.

You should delegate running bash commands (particularly ones that are likely to produce lots of output) such as investigating with the `aws` CLI, using the `gh` CLI, digging through logs to `Bash` sub-agents. 

You should use separate sub-agents for separate tasks, and you may launch them in parallel - but do not delegate multiple tasks that are likely to have significant overlap to separate sub-agents.

IMPORTANT: if the user has already given you a task, you should proceed with that task using this approach. 

If you have not already been explicitly given a taks, you should ask the user what task they would like for you to work on - do not assume or begin working on a ticket autoatically.