# AOF mod
This repository contains a Claude Code mod for the Agent Orchestrator Framework. The purpose of this mod is to provide a way to track and inspect the work performed by the orchestrator and the sub agents.

## Conditions
The mod works when working on a session using the [Agent Orchestrator Framework](https://github.com/vsfa/agent_orchestrator_framework).

## Install
To install this plugin make sure you have the marketplace added to Claude Code:

`claude plugin marketplace add vsfa/vsfa-marketplace`

then add the plugin:
`claude plugin install aof-mod@vsfa-marketplace`

## Mod content
This mod displays a panel that contains 2 sub-panels:
* A top panel for the orchestrator activity (decision or information)
* A bottom panel with teach displays the subagents activity

## Interactions
User can click on a subagent listed activity to see more details such as time of execution, input for the task, and output of the agent.