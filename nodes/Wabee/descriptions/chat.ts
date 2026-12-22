import type { INodeProperties } from 'n8n-workflow';
import { chatNumberOption, contactField } from './common';

const show = (...operation: string[]) => ({ resource: ['chat'], operation });

export const chatDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['chat'] } },
		options: [
			{
				name: 'Assign',
				value: 'assign',
				description: 'Assign a chat to someone on your team',
				action: 'Assign chat',
			},
			{
				name: 'Close',
				value: 'close',
				description: 'Close a chat, so the chatbot and AI agent can answer again',
				action: 'Close chat',
			},
			{
				name: 'Get Messages',
				value: 'getMessages',
				description: 'Retrieve the latest messages of a chat, newest first',
				action: 'Get messages of chat',
			},
			{
				name: 'Reopen',
				value: 'reopen',
				description: 'Reopen a closed chat',
				action: 'Reopen chat',
			},
			{
				name: 'Unassign',
				value: 'unassign',
				description: 'Take a chat off the person it is assigned to',
				action: 'Unassign chat',
			},
		],
		default: 'getMessages',
	},
	contactField('phone', 'Phone', { resource: ['chat'] }),
	{
		displayName: 'Assign To',
		name: 'assignTo',
		type: 'resourceLocator',
		required: true,
		default: { mode: 'list', value: '' },
		description: 'Someone on your team in Wabee',
		displayOptions: { show: show('assign') },
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				placeholder: 'Choose a person...',
				typeOptions: { searchListMethod: 'searchTeam', searchable: true },
			},
			{
				displayName: 'By Email',
				name: 'email',
				type: 'string',
				placeholder: 'e.g. ann@example.com',
			},
		],
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 100 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: { show: show('getMessages') },
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: { resource: ['chat'] } },
		options: [chatNumberOption],
	},
];
