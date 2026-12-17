/**
 * Lectura de plantillas de WhatsApp y armado de sus parámetros para Meta.
 * Sin dependencias de servidor: lo usan los formularios y el motor de envío.
 */

/** Marcador que se reemplaza por el primer nombre de cada cliente al enviar. */
export const CONTACT_NAME_TOKEN = '{{nombre}}';

export interface TemplateComponentDef {
    type: string;
    format?: string;
    text?: string;
    buttons?: { type: string; text?: string; url?: string }[];
}

export interface TemplateDef {
    name: string;
    language: string;
    status: string;
    category: string;
    parameter_format?: string;
    components: TemplateComponentDef[];
}

export type ParamField = {
    key: string;
    /** Nombre del marcador tal como aparece en la plantilla: «1» o «nombre_cliente». */
    placeholder: string;
    section: 'header' | 'body' | 'button';
    kind: 'text' | 'media';
    label: string;
    buttonIndex?: number;
    mediaFormat?: 'IMAGE' | 'VIDEO' | 'DOCUMENT';
};

const PLACEHOLDER = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

function placeholders(text?: string) {
    if (!text) return [];
    const found = [...text.matchAll(PLACEHOLDER)].map((m) => m[1]);
    return [...new Set(found)];
}

const isNumeric = (p: string) => /^\d+$/.test(p);

export function templateFields(template: TemplateDef): ParamField[] {
    const fields: ParamField[] = [];
    const header = template.components.find((c) => c.type === 'HEADER');
    if (header?.format === 'TEXT') {
        for (const p of placeholders(header.text)) {
            fields.push({ key: `h:${p}`, placeholder: p, section: 'header', kind: 'text', label: `Encabezado · ${p}` });
        }
    } else if (header?.format === 'IMAGE' || header?.format === 'VIDEO' || header?.format === 'DOCUMENT') {
        const what = header.format === 'IMAGE' ? 'la imagen' : header.format === 'VIDEO' ? 'el video' : 'el documento';
        fields.push({ key: 'h:media', placeholder: 'media', section: 'header', kind: 'media', mediaFormat: header.format, label: `Enlace de ${what}` });
    }

    const body = template.components.find((c) => c.type === 'BODY');
    for (const p of placeholders(body?.text)) {
        fields.push({ key: `b:${p}`, placeholder: p, section: 'body', kind: 'text', label: isNumeric(p) ? `Variable ${p}` : p.replace(/_/g, ' ') });
    }

    const buttons = template.components.find((c) => c.type === 'BUTTONS')?.buttons ?? [];
    buttons.forEach((button, index) => {
        if (button.type !== 'URL') return;
        for (const p of placeholders(button.url)) {
            fields.push({ key: `u:${index}:${p}`, placeholder: p, section: 'button', kind: 'text', buttonIndex: index, label: `Final del enlace del botón «${button.text}»` });
        }
    });
    return fields;
}

function textParam(field: ParamField, value: string) {
    return isNumeric(field.placeholder)
        ? { type: 'text', text: value }
        : { type: 'text', parameter_name: field.placeholder, text: value };
}

/** Componentes listos para la API de Meta. */
export function buildComponents(template: TemplateDef, values: Record<string, string>) {
    const fields = templateFields(template);
    const components: Record<string, unknown>[] = [];

    const header = fields.filter((f) => f.section === 'header');
    if (header.length) {
        const media = header.find((f) => f.kind === 'media');
        if (media) {
            const kind = media.mediaFormat!.toLowerCase();
            components.push({ type: 'header', parameters: [{ type: kind, [kind]: { link: values[media.key]?.trim() } }] });
        } else {
            components.push({ type: 'header', parameters: header.map((f) => textParam(f, values[f.key] ?? '')) });
        }
    }

    const body = fields.filter((f) => f.section === 'body');
    if (body.length) components.push({ type: 'body', parameters: body.map((f) => textParam(f, values[f.key] ?? '')) });

    const byButton = new Map<number, ParamField[]>();
    for (const f of fields.filter((f) => f.section === 'button')) {
        byButton.set(f.buttonIndex!, [...(byButton.get(f.buttonIndex!) ?? []), f]);
    }
    for (const [index, list] of byButton) {
        components.push({
            type: 'button',
            sub_type: 'url',
            index: String(index),
            parameters: list.map((f) => ({ type: 'text', text: values[f.key] ?? '' })),
        });
    }
    return components;
}

function fill(text: string, section: 'header' | 'body', values: Record<string, string>, sampleName?: string) {
    return text.replace(PLACEHOLDER, (whole, p) => {
        const value = values[`${section === 'header' ? 'h' : 'b'}:${p}`];
        if (!value) return whole;
        return sampleName ? value.split(CONTACT_NAME_TOKEN).join(sampleName) : value;
    });
}

/** Texto del mensaje con los valores puestos (el nombre del cliente queda como marcador si no se da uno de ejemplo). */
export function renderTemplateText(template: TemplateDef, values: Record<string, string>, sampleName?: string) {
    const header = template.components.find((c) => c.type === 'HEADER');
    const body = template.components.find((c) => c.type === 'BODY');
    const footer = template.components.find((c) => c.type === 'FOOTER');
    return {
        header: header?.format === 'TEXT' && header.text ? fill(header.text, 'header', values, sampleName) : '',
        body: body?.text ? fill(body.text, 'body', values, sampleName) : '',
        footer: footer?.text ?? '',
        buttons: template.components.find((c) => c.type === 'BUTTONS')?.buttons ?? [],
        mediaFormat: header && header.format !== 'TEXT' ? header.format : undefined,
    };
}

/** «promo_navidad_2026» → «Promo navidad 2026». */
export function prettyTemplateName(name: string) {
    const s = name.replace(/_/g, ' ').trim();
    return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Normaliza un número a formato internacional sin «+». Diez dígitos que
 * empiezan por 3 se toman como celular colombiano.
 */
export function normalizePhone(raw: string): string | null {
    const digits = raw.replace(/\D/g, '');
    if (digits.length === 10 && digits.startsWith('3')) return `57${digits}`;
    if (digits.length >= 11 && digits.length <= 15) return digits;
    return null;
}
