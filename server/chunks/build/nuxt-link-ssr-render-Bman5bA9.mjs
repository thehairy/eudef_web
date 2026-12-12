import { s as server_renderer_exports, v as vue_exports } from '../virtual/entry.mjs';

// ../../node_modules/.pnpm/nuxt@4.7.1_@babel+plugin-syntax-jsx@7.29.17_@babel+core@7.29.17_supports-color@10.2.2___2d81af66d26c7f86c765f5887161e11d/node_modules/nuxt/dist/app/components/nuxt-link-ssr-render.js
/**
* Renders a template `<NuxtLink>` straight into the parent's SSR buffer, without a component
* instance, when the link resolves to a static anchor.
*/
function ssrRenderNuxtLink(comp, props, slots, parent, slotScopeId) {
	const state = props && slots && comp.__ssrLink?.(props, parent);
	if (!state || !slots) return (0, server_renderer_exports.ssrRenderComponent)(comp, props, slots, parent, slotScopeId);
	let html = (state.openTag ?? `<a${(0, server_renderer_exports.ssrRenderAttrs)(state.attrs())}`) + ssrScopeIds(slotScopeId) + ">";
	let buffer;
	const push = (item) => {
		if (buffer) buffer.push(item);
		else if (typeof item === "string") html += item;
		else {
			buffer = [html, item];
			buffer.hasAsync = true;
		}
	};
	const ret = slots.default?.(state.link, push, parent, slotScopeId ? " " + slotScopeId : "");
	if (ret !== void 0) {
		html = "";
		buffer = void 0;
		(0, server_renderer_exports.ssrRenderVNode)(push, (0, vue_exports.h)("a", state.attrs(), ret), parent, slotScopeId);
		return buffer ?? html;
	}
	if (buffer) {
		buffer.push("</a>");
		return buffer;
	}
	return html + "</a>";
}
function ssrScopeIds(slotScopeId) {
	const scopeId = ((0, vue_exports.getCurrentInstance)()?.type)?.__scopeId;
	let ids = scopeId ? " " + scopeId : "";
	if (slotScopeId) {
		for (const id of slotScopeId.trim().split(" ")) if (id && id !== scopeId) ids += " " + id;
	}
	return ids;
}

export { ssrRenderNuxtLink as s };
//# sourceMappingURL=nuxt-link-ssr-render-Bman5bA9.mjs.map
