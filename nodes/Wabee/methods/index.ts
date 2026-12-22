import type {
	ILoadOptionsFunctions,
	INodeListSearchResult,
	INodePropertyOptions,
	ResourceMapperFields,
} from 'n8n-workflow';
import type { Template, TemplateField } from '../shared/template';
import { fieldId, parseTemplateId, templateId } from '../shared/template';
import type { ApiPath } from '../shared/transport';
import { apiPath, wabeeRequest, wabeeRequestAll } from '../shared/transport';

interface Named {
	id: string;
	name: string;
}

const matches = (filter: string | undefined, ...texts: Array<string | null>) =>
	!filter || texts.some((t) => t?.toLowerCase().includes(filter.toLowerCase()));

async function getApprovedTemplates(this: ILoadOptionsFunctions): Promise<Template[]> {
	const { templates } = await wabeeRequest.call(this, 'GET', apiPath`/templates`);
	return templates as Template[];
}

const fieldsOf = (template: Template) => (template.fields as unknown as TemplateField[]) ?? [];

async function searchNamed(
	this: ILoadOptionsFunctions,
	path: ApiPath,
	key: string,
	filter?: string,
): Promise<INodeListSearchResult> {
	const answer = await wabeeRequest.call(this, 'GET', path);
	return {
		results: (answer[key] as unknown as Named[])
			.filter((row) => matches(filter, row.name))
			.map((row) => ({ name: row.name, value: row.id })),
	};
}

export const listSearch = {
	async searchTemplates(
		this: ILoadOptionsFunctions,
		filter?: string,
	): Promise<INodeListSearchResult> {
		const templates = await getApprovedTemplates.call(this);
		// Wabee's API can't start a campaign with a picture, video or document header yet.
		const isCampaign = this.getCurrentNodeParameter('resource') === 'campaign';
		return {
			results: templates
				.filter((t) => !isCampaign || !fieldsOf(t).some((f) => f.in === 'headerMediaUrl'))
				.filter((t) => matches(filter, t.name, t.body))
				.map((t) => ({ name: `${t.name} (${t.language})`, value: templateId(t) })),
		};
	},

	async searchForms(this: ILoadOptionsFunctions, filter?: string): Promise<INodeListSearchResult> {
		return await searchNamed.call(this, apiPath`/forms`, 'forms', filter);
	},

	async searchSequences(
		this: ILoadOptionsFunctions,
		filter?: string,
	): Promise<INodeListSearchResult> {
		return await searchNamed.call(this, apiPath`/sequences`, 'sequences', filter);
	},

	async searchSegments(
		this: ILoadOptionsFunctions,
		filter?: string,
	): Promise<INodeListSearchResult> {
		return await searchNamed.call(this, apiPath`/segments`, 'segments', filter);
	},

	async searchCampaigns(
		this: ILoadOptionsFunctions,
		filter?: string,
	): Promise<INodeListSearchResult> {
		const campaigns = await wabeeRequestAll.call(this, apiPath`/campaigns`, 'campaigns', {
			limit: 200,
		});
		return {
			results: (campaigns as unknown as Named[])
				.filter((c) => matches(filter, c.name))
				.map((c) => ({ name: c.name, value: c.id })),
		};
	},

	async searchTeam(this: ILoadOptionsFunctions, filter?: string): Promise<INodeListSearchResult> {
		const { team } = (await wabeeRequest.call(this, 'GET', apiPath`/team`)) as {
			team: Array<{ name: string | null; email: string | null }>;
		};
		return {
			results: team
				.filter((person): person is { name: string | null; email: string } => !!person.email)
				.filter((person) => matches(filter, person.name, person.email))
				.map((person) => ({
					name: person.name ? `${person.name} (${person.email})` : person.email,
					value: person.email,
				})),
		};
	},
};

export const loadOptions = {
	async getNumbers(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		const { numbers } = (await wabeeRequest.call(this, 'GET', apiPath`/numbers`)) as {
			numbers: Array<{ id: string; phone: string; name: string | null; label: string | null }>;
		};
		return numbers.map((n) => {
			const name = n.label || n.name;
			return { name: name ? `${n.phone} (${name})` : n.phone, value: n.id };
		});
	},

	async getTags(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		const { tags } = (await wabeeRequest.call(this, 'GET', apiPath`/tags`)) as {
			tags: Named[];
		};
		return tags.map((t) => ({ name: t.name, value: t.id }));
	},

	async getCustomFields(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		const { fields } = (await wabeeRequest.call(this, 'GET', apiPath`/fields`)) as {
			fields: Array<{ key: string; label: string }>;
		};
		return fields.map((f) => ({ name: f.label, value: f.key }));
	},
};

export const resourceMapping = {
	/** One box for each value the chosen template needs. */
	async getTemplateFields(this: ILoadOptionsFunctions): Promise<ResourceMapperFields> {
		const picked = this.getCurrentNodeParameter('template', { extractValue: true });
		if (typeof picked !== 'string' || !picked) return { fields: [] };
		const { name, language } = parseTemplateId(picked);
		const template = (await getApprovedTemplates.call(this)).find(
			(t) => t.name === name && (!language || t.language === language),
		);
		if (!template) {
			return {
				fields: [],
				emptyFieldsNotice: `No approved template called '${picked}' was found in Wabee.`,
			};
		}
		return {
			fields: fieldsOf(template).map((f) => ({
				id: fieldId(f),
				displayName: f.label,
				type: 'string' as const,
				required: true,
				display: true,
				defaultMatch: false,
				canBeUsedToMatch: false,
			})),
			emptyFieldsNotice: 'This template has no values to fill in.',
		};
	},
};
