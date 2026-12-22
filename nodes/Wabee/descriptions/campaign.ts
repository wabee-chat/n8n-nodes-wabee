import type { INodeProperties } from 'n8n-workflow';
import { fromNumberOption, idempotencyKeyOption, returnAllFields, templateFields } from './common';

const show = (...operation: string[]) => ({ resource: ['campaign'], operation });

export const campaignDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['campaign'] } },
		options: [
			{
				name: 'Cancel',
				value: 'cancel',
				description: 'Stop a scheduled or sending campaign. Messages already sent stay sent.',
				action: 'Cancel campaign',
			},
			{
				name: 'Create',
				value: 'create',
				description: 'Start a campaign: send a template to many contacts, now or later',
				action: 'Create campaign',
			},
			{
				name: 'Get',
				value: 'get',
				description: 'Retrieve a campaign with its status and results',
				action: 'Get campaign',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'Retrieve a list of campaigns, newest first',
				action: 'Get many campaigns',
			},
		],
		default: 'getAll',
	},
	{
		displayName: 'Campaign',
		name: 'campaign',
		type: 'resourceLocator',
		required: true,
		default: { mode: 'list', value: '' },
		displayOptions: { show: show('get', 'cancel') },
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				placeholder: 'Choose a campaign...',
				typeOptions: { searchListMethod: 'searchCampaigns', searchable: true },
			},
			{ displayName: 'By ID', name: 'id', type: 'string', placeholder: 'e.g. Vb7nR2kLq9TzX4mE' },
		],
	},
	{
		displayName: 'Name',
		name: 'name',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Spring sale',
		description: 'What the campaign is called in Wabee. Customers never see it.',
		displayOptions: { show: show('create') },
	},
	...templateFields(show('create')),
	{
		displayName: 'Send To',
		name: 'sendTo',
		type: 'options',
		noDataExpression: true,
		options: [
			{ name: 'Contacts With Tags', value: 'tags' },
			{ name: 'Everyone', value: 'everyone' },
			{ name: 'Segment', value: 'segment' },
		],
		default: 'tags',
		description:
			'Who gets it. Only contacts who opted in are messaged, unless you change that in the options.',
		displayOptions: { show: show('create') },
	},
	{
		displayName: 'Tag Names or IDs',
		name: 'tags',
		type: 'multiOptions',
		typeOptions: { loadOptionsMethod: 'getTags' },
		required: true,
		default: [],
		description:
			'Contacts with any of these tags get it. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
		displayOptions: { show: { ...show('create'), sendTo: ['tags'] } },
	},
	{
		displayName: 'Segment',
		name: 'segment',
		type: 'resourceLocator',
		required: true,
		default: { mode: 'list', value: '' },
		displayOptions: { show: { ...show('create'), sendTo: ['segment'] } },
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				placeholder: 'Choose a segment...',
				typeOptions: { searchListMethod: 'searchSegments', searchable: true },
			},
			{ displayName: 'By ID', name: 'id', type: 'string', placeholder: 'e.g. k3J8sQ2mVx' },
		],
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: show('create') },
		options: [
			{
				displayName: 'Exclude Tag Names or IDs',
				name: 'excludeTags',
				type: 'multiOptions',
				typeOptions: { loadOptionsMethod: 'getTags' },
				default: [],
				description:
					'Contacts with any of these tags are left out. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			fromNumberOption,
			idempotencyKeyOption,
			{
				displayName: 'Include Unknown Opt-In',
				name: 'includeUnknownOptIn',
				type: 'boolean',
				default: false,
				description:
					'Whether to also message contacts who neither opted in nor out. Only do this for people you know agreed to hear from you.',
			},
			{
				displayName: 'Send At',
				name: 'sendAt',
				type: 'dateTime',
				default: '',
				description:
					"When to send, up to 25 days ahead, in the workflow's time zone. Leave it out to send now.",
			},
		],
	},
	...returnAllFields(show('getAll'), 'campaigns'),
];
