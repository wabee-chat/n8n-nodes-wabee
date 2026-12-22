import type { INodeProperties } from 'n8n-workflow';

type Show = Record<string, Array<string | boolean>>;

export const contactField = (
	name: 'to' | 'phone',
	displayName: string,
	show: Show,
): INodeProperties => ({
	displayName,
	name,
	type: 'string',
	required: true,
	default: '',
	placeholder: 'e.g. +14155550123',
	description:
		"Phone number with country code. A contact's ID works too, for customers who hide their number.",
	displayOptions: { show },
});

export const templateFields = (show: Show): INodeProperties[] => [
	{
		displayName: 'Template',
		name: 'template',
		type: 'resourceLocator',
		required: true,
		default: { mode: 'list', value: '' },
		description: 'The approved WhatsApp template to send',
		displayOptions: { show },
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				placeholder: 'Choose a template...',
				typeOptions: { searchListMethod: 'searchTemplates', searchable: true },
			},
			{
				displayName: 'By Name',
				name: 'name',
				type: 'string',
				placeholder: 'e.g. order_shipped:en',
				hint: 'The name, then a colon and the language if the template exists in more than one',
			},
		],
	},
	{
		displayName: 'Specify Values',
		name: 'specifyValues',
		type: 'options',
		noDataExpression: true,
		options: [
			{
				name: 'Using Fields Below',
				value: 'fields',
				description: 'Fill in one box for each value the template needs',
			},
			{
				name: 'Using JSON',
				value: 'json',
				description: 'Useful when the template itself comes from an expression',
			},
		],
		default: 'fields',
		description: "How to fill in the template's variables, header and buttons",
		displayOptions: { show },
	},
	{
		displayName: 'Template Values',
		name: 'templateValues',
		type: 'resourceMapper',
		noDataExpression: true,
		default: { mappingMode: 'defineBelow', value: null },
		description: 'The values this template needs',
		displayOptions: { show: { ...show, specifyValues: ['fields'] } },
		typeOptions: {
			loadOptionsDependsOn: ['template.value'],
			resourceMapper: {
				resourceMapperMethod: 'getTemplateFields',
				mode: 'add',
				fieldWords: { singular: 'value', plural: 'values' },
				addAllFields: true,
				supportAutoMap: false,
				multiKeyMatch: false,
				hideNoDataError: true,
			},
		},
	},
	{
		displayName: 'Template Values (JSON)',
		name: 'templateValuesJson',
		type: 'json',
		required: true,
		default: '{\n  "variables": { "1": "Emma" }\n}',
		description:
			'An object with "variables", "header", "headerMediaUrl" and "buttons", as far as the template needs them. <a href="https://wabee.chat/developers/api-reference#send-a-template">See the API reference</a>.',
		displayOptions: { show: { ...show, specifyValues: ['json'] } },
	},
];

export const returnAllFields = (show: Show, what: string): INodeProperties[] => [
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: { show },
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 50,
		description: 'Max number of results to return',
		hint: `Up to this many ${what}`,
		displayOptions: { show: { ...show, returnAll: [false] } },
	},
];

export const simplifyField = (show: Show): INodeProperties => ({
	displayName: 'Simplify',
	name: 'simplify',
	type: 'boolean',
	default: true,
	description: 'Whether to return a simplified version of the response instead of the raw data',
	displayOptions: { show },
});

export const fromNumberOption: INodeProperties = {
	displayName: 'From Number Name or ID',
	name: 'from',
	type: 'options',
	typeOptions: { loadOptionsMethod: 'getNumbers' },
	default: '',
	description:
		'The WhatsApp number to send from. Leave it out to use your main number, or for replies the number the customer wrote to. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
};

export const chatNumberOption: INodeProperties = {
	displayName: 'WhatsApp Number Name or ID',
	name: 'number',
	type: 'options',
	typeOptions: { loadOptionsMethod: 'getNumbers' },
	default: '',
	description:
		'Which of your numbers the chat is on. Leave it out to use the most recent chat. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
};

export const idempotencyKeyOption: INodeProperties = {
	displayName: 'Idempotency Key',
	name: 'idempotencyKey',
	type: 'string',
	default: '',
	placeholder: 'e.g. order-4521-shipped',
	description:
		'A text of your own, such as an order ID. If the same request comes again with the same key within 24 hours, nothing is sent twice.',
};
