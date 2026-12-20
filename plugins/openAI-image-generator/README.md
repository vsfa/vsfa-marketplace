# OpenAI-image-generator plugin
This repository contains a Claude Code plugin that gives Claude code the ability to generate images using GPT image 1.5 and save them to disk. The skill triggers when you use words such as "generate an image..." or "create a picture of..."...

## Conditions
This plugin requires that you have `OPENAI_API_KEY` set as an environment variable.

## Install
To install this plugin make sure you have the marketplace added to Claude Code:

`claude plugin marketplace add vsfa/vsfa-marketplace`

then add the plugin:
`claude plugin install openai-image-generator@vsfa-marketplace`

