import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class WabeeApi implements ICredentialType {
	name = 'wabeeApi';

	displayName = 'Wabee API';

	icon: Icon = { light: 'file:../icons/wabee.svg', dark: 'file:../icons/wabee.svg' };

	documentationUrl = 'https://wabee.chat/developers/authentication';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			description:
				'In Wabee, open Developers → API and create a key. Only owners and admins can do this.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://api.wabee.chat/v1',
			url: '/account',
			method: 'GET',
		},
	};
}
