import type { INodeProperties } from 'n8n-workflow';
import { contactField, returnAllFields, simplifyField } from './common';

const show = (...operation: string[]) => ({ resource: ['contact'], operation });

export const contactDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['contact'] } },
		options: [
			{
				name: 'Create or Update',
				value: 'upsert',
				description:
					'Create a new contact, or update the current one if it already exists (upsert)',
				action: 'Create or update contact',
			},
			{
				name: 'Delete',
				value: 'delete',
				description: 'Delete a contact. Their chat stays in the Team Inbox.',
				action: 'Delete contact',
			},
			{
				name: 'Get',
				value: 'get',
				description: 'Retrieve a contact by phone number or ID',
				action: 'Get contact',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'Retrieve a list of contacts',
				action: 'Get many contacts',
			},
			{
				name: 'Remove Tag',
				value: 'removeTag',
				description: 'Take a tag off a contact',
				action: 'Remove tag from contact',
			},
		],
		default: 'upsert',
	},
	contactField('phone', 'Phone', show('upsert', 'get', 'delete', 'removeTag')),
	{
		displayName: 'Tag Name or ID',
		name: 'tag',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getTags' },
		required: true,
		default: '',
		description:
			'The tag to take off. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
		displayOptions: { show: show('removeTag') },
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show('upsert') },
		options: [
			{
				displayName: 'Custom Fields',
				name: 'customFields',
				type: 'fixedCollection',
				typeOptions: { multipleValues: true },
				placeholder: 'Add Custom Field',
				default: {},
				options: [
					{
						displayName: 'Field',
						name: 'field',
						values: [
							{
								displayName: 'Field Name or ID',
								name: 'key',
								type: 'options',
								typeOptions: { loadOptionsMethod: 'getCustomFields' },
								default: '',
								description:
									'Use an expression to add a new field, such as last_order_id. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
							},
							{
								displayName: 'Value',
								name: 'value',
								type: 'string',
								default: '',
								description: 'Leave it empty to clear the field',
							},
						],
					},
				],
			},
			{
				displayName: 'Email',
				name: 'email',
				type: 'string',
				placeholder: 'e.g. name@email.com',
				default: '',
			},
			{
				displayName: 'Name',
				name: 'name',
				type: 'string',
				placeholder: 'e.g. Emma Wilson',
				default: '',
			},
			{
				displayName: 'Opt-In',
				name: 'optIn',
				type: 'options',
				options: [
					{
						name: 'Opted In',
						value: 'opted_in',
						description: 'They agreed to get messages. This never undoes an opt-out.',
					},
					{
						name: 'Opted Out',
						value: 'opted_out',
						description: 'They asked not to get messages',
					},
				],
				default: 'opted_in',
				description: 'Whether the contact agreed to get WhatsApp messages from you',
			},
			{
				displayName: 'Tags to Add',
				name: 'tags',
				type: 'string',
				default: '',
				placeholder: 'e.g. vip, spring-sale',
				description: 'Separate several with commas. Tags the contact already has are kept.',
			},
			{
				displayName: 'Tags to Remove',
				name: 'removeTags',
				type: 'string',
				default: '',
				placeholder: 'e.g. lead',
				description: 'Separate several with commas',
			},
		],
	},
	...returnAllFields(show('getAll'), 'contacts'),
	{
		displayName: 'Filter By',
		name: 'filterBy',
		type: 'options',
		noDataExpression: true,
		options: [
			{ name: 'Email', value: 'email', description: 'Contacts with exactly this email address' },
			{ name: 'Name', value: 'name', description: 'Contacts whose name starts with this' },
			{ name: 'No Filter', value: 'none', description: 'Every contact' },
			{ name: 'Phone', value: 'phone', description: 'The contact with this phone number' },
			{ name: 'Tag', value: 'tag', description: 'Contacts with this tag' },
		],
		default: 'none',
		displayOptions: { show: show('getAll') },
	},
	{
		displayName: 'Email',
		name: 'email',
		type: 'string',
		required: true,
		placeholder: 'e.g. name@email.com',
		default: '',
		displayOptions: { show: { ...show('getAll'), filterBy: ['email'] } },
	},
	{
		displayName: 'Name',
		name: 'name',
		type: 'string',
		required: true,
		placeholder: 'e.g. Emma',
		default: '',
		displayOptions: { show: { ...show('getAll'), filterBy: ['name'] } },
	},
	{
		displayName: 'Phone',
		name: 'phone',
		type: 'string',
		required: true,
		placeholder: 'e.g. +14155550123',
		default: '',
		displayOptions: { show: { ...show('getAll'), filterBy: ['phone'] } },
	},
	{
		displayName: 'Tag Name or ID',
		name: 'tag',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getTags' },
		required: true,
		default: '',
		description:
			'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
		displayOptions: { show: { ...show('getAll'), filterBy: ['tag'] } },
	},
	simplifyField(show('get', 'getAll', 'upsert', 'removeTag')),
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: { ...show('getAll'), filterBy: ['none', 'tag'] } },
		options: [
			{
				displayName: 'Newest First',
				name: 'newestFirst',
				type: 'boolean',
				default: true,
				description: 'Whether to start with the contacts added last',
			},
		],
	},
];
