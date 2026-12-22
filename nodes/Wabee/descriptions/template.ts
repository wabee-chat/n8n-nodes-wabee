import type { INodeProperties } from 'n8n-workflow';
import { returnAllFields, simplifyField } from './common';

const show = { resource: ['template'], operation: ['getAll'] };

export const templateDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['template'] } },
		options: [
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'Retrieve a list of approved templates and the values each one needs',
				action: 'Get many templates',
			},
		],
		default: 'getAll',
	},
	...returnAllFields(show, 'templates'),
	simplifyField(show),
];
