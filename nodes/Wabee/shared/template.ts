import type { IDataObject } from 'n8n-workflow';

/** One value a template needs, as Wabee describes it: `in` is the property of `template` it goes in. */
export interface TemplateField {
	in: 'variables' | 'buttons' | 'header' | 'headerMediaUrl';
	key: string | null;
	label: string;
}

export interface Template extends IDataObject {
	name: string;
	language: string;
	category: string;
	body: string | null;
}

/** A template is picked by name and language together, since one name can exist in several languages. */
export const templateId = (t: { name: string; language: string }) => `${t.name}:${t.language}`;

/** "order_shipped:en", or just "order_shipped" when it exists in one language. */
export function parseTemplateId(id: string): { name: string; language?: string } {
	const [name, language] = id.trim().split(':');
	return language ? { name, language } : { name };
}

const SEPARATOR = '__';

export const fieldId = (f: TemplateField) =>
	f.key === null ? f.in : `${f.in}${SEPARATOR}${f.key}`;

/** The form's flat values, put back where Wabee's API expects them. */
export function templateValues(values: IDataObject): IDataObject {
	const result: IDataObject = {};
	for (const [id, value] of Object.entries(values)) {
		if (value === null || value === undefined) continue;
		const at = id.indexOf(SEPARATOR);
		if (at === -1) {
			result[id] = value;
			continue;
		}
		const group = id.slice(0, at);
		result[group] = {
			...((result[group] as IDataObject | undefined) ?? {}),
			[id.slice(at + SEPARATOR.length)]: value,
		};
	}
	return result;
}
