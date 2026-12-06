import { v as vue_exports, K as useComponentProps, L as useLocale, H as useAppConfig, M as useForwardProps, N as tv, s as server_renderer_exports, a as ssrRenderList, r as renderList, O as useForwardExpose, P as useVModel, Q as injectToastProviderContext, R as resolveAs, S as Primitive, T as Slot, U as useForwardProps$1, V as isUnsafeComponent, W as defu, X as mergeClasses, Y as renderSlotFragments, Z as unrefElement, a0 as useCollection, a1 as useRafFn, a2 as getAnnounceTextContent, a3 as useResizeObserver, a4 as VIEWPORT_PAUSE, a5 as VIEWPORT_RESUME, a6 as onKeyStroke, a7 as isDeltaInDirection, a8 as handleAndDispatchCustomEvent, a9 as createContext, aa as useRoute, k as useNuxtApp, ab as omit, l as hasProtocol, ac as isUnsafeAs, ad as defaultWindow, ae as getActiveElement, af as useTimeout, ag as VisuallyHidden_default, ah as isEqual, ai as serialize } from '../virtual/entry.mjs';
import { t as components_default } from './components-CVFMy3-h.mjs';
import { s as ssrRenderNuxtLink, N as NuxtLink } from './nuxt-link-KxEcA1lD.mjs';
import 'node:http';
import 'node:https';
import 'node:zlib';
import 'node:stream';
import 'node:buffer';
import 'node:util';
import 'node:url';
import 'node:net';
import 'node:fs';
import 'node:path';
import '../routes/renderer.mjs';
import '../nitro/nitro.mjs';
import 'unhead/server';
import '../_/vue.mjs';
import 'unhead/legacy';
import 'unhead/plugins';
import 'node:events';
import 'node:crypto';
import '@iconify/utils';
import 'consola';
import 'vue-bundle-renderer/runtime';
import 'nostics';
import 'devalue';
import 'tailwind-variants';
import 'node:module';
import './dist-DoKdccrn.mjs';

// ../../node_modules/.pnpm/reka-ui@2.11.0_vue@3.5.47_typescript@6.0.3_/node_modules/reka-ui/dist/shared/nullish.js
function isNullish(value) {
	return value === null || value === void 0;
}
// ../../node_modules/.pnpm/reka-ui@2.11.0_vue@3.5.47_typescript@6.0.3_/node_modules/reka-ui/dist/shared/useStateMachine.js
/**
* The `useStateMachine` function is a TypeScript function that creates a state machine and returns the
* current state and a dispatch function to update the state based on events.
* @param initialState - The `initialState` parameter is the initial state of the state machine. It
* represents the starting point of the state machine's state.
* @param machine - The `machine` parameter is an object that represents a state machine. It should
* have keys that correspond to the possible states of the machine, and the values should be objects
* that represent the possible events and their corresponding next states.
* @returns The `useStateMachine` function returns an object with two properties: `state` and
* `dispatch`.
*/
function useStateMachine(initialState, machine) {
	const state = (0, vue_exports.ref)(initialState);
	function reducer(event) {
		return machine[state.value][event] ?? state.value;
	}
	const dispatch = (event) => {
		state.value = reducer(event);
	};
	return {
		state,
		dispatch
	};
}
// ../../node_modules/.pnpm/reka-ui@2.11.0_vue@3.5.47_typescript@6.0.3_/node_modules/reka-ui/dist/Presence/usePresence.js
function usePresence(present, node) {
	const stylesRef = (0, vue_exports.ref)({});
	const prevAnimationNameRef = (0, vue_exports.ref)("none");
	const prevPresentRef = (0, vue_exports.ref)(present);
	const initialState = present.value ? "mounted" : "unmounted";
	let timeoutId;
	const ownerWindow = node.value?.ownerDocument.defaultView ?? defaultWindow;
	const { state, dispatch } = useStateMachine(initialState, {
		mounted: {
			UNMOUNT: "unmounted",
			ANIMATION_OUT: "unmountSuspended"
		},
		unmountSuspended: {
			MOUNT: "mounted",
			ANIMATION_END: "unmounted"
		},
		unmounted: { MOUNT: "mounted" }
	});
	(0, vue_exports.watch)(present, async (currentPresent, prevPresent) => {
		const hasPresentChanged = prevPresent !== currentPresent;
		await (0, vue_exports.nextTick)();
		if (hasPresentChanged) {
			const prevAnimationName = prevAnimationNameRef.value;
			const currentAnimationName = getAnimationName(node.value);
			if (currentPresent) {
				dispatch("MOUNT");
			} else if (currentAnimationName === "none" || currentAnimationName === "undefined" || stylesRef.value?.display === "none") dispatch("UNMOUNT");
			else if (prevPresent && prevAnimationName !== currentAnimationName) dispatch("ANIMATION_OUT");
			else dispatch("UNMOUNT");
		}
	}, { immediate: true });
	/**
	* Triggering an ANIMATION_OUT during an ANIMATION_IN will fire an `animationcancel`
	* event for ANIMATION_IN after we have entered `unmountSuspended` state. So, we
	* make sure we only trigger ANIMATION_END for the currently active animation.
	*/
	const handleAnimationEnd = (event) => {
		if (event.target !== node.value) return;
		const currentAnimationName = getAnimationName(node.value);
		const isCurrentAnimation = currentAnimationName.includes(CSS.escape(event.animationName));
		state.value === "mounted" ? "enter" : "leave";
		if (isCurrentAnimation) {
			dispatch("ANIMATION_END");
			if (!prevPresentRef.value) {
				const currentFillMode = node.value.style.animationFillMode;
				node.value.style.animationFillMode = "forwards";
				timeoutId = ownerWindow?.setTimeout(() => {
					if (node.value?.style.animationFillMode === "forwards") node.value.style.animationFillMode = currentFillMode;
				});
			}
		}
		if (currentAnimationName === "none") dispatch("ANIMATION_END");
	};
	const handleAnimationStart = (event) => {
		if (event.target === node.value) prevAnimationNameRef.value = getAnimationName(node.value);
	};
	(0, vue_exports.watch)(node, (newNode, oldNode) => {
		if (newNode) {
			stylesRef.value = getComputedStyle(newNode);
			newNode.addEventListener("animationstart", handleAnimationStart);
			newNode.addEventListener("animationcancel", handleAnimationEnd);
			newNode.addEventListener("animationend", handleAnimationEnd);
		} else {
			dispatch("ANIMATION_END");
			if (timeoutId !== void 0) ownerWindow?.clearTimeout(timeoutId);
			oldNode?.removeEventListener("animationstart", handleAnimationStart);
			oldNode?.removeEventListener("animationcancel", handleAnimationEnd);
			oldNode?.removeEventListener("animationend", handleAnimationEnd);
		}
	}, { immediate: true });
	(0, vue_exports.watch)(state, () => {
		const currentAnimationName = getAnimationName(node.value);
		prevAnimationNameRef.value = state.value === "mounted" ? currentAnimationName : "none";
	});
	return { isPresent: (0, vue_exports.computed)(() => ["mounted", "unmountSuspended"].includes(state.value)) };
}
function getAnimationName(node) {
	return node ? getComputedStyle(node).animationName || "none" : "none";
}
// ../../node_modules/.pnpm/reka-ui@2.11.0_vue@3.5.47_typescript@6.0.3_/node_modules/reka-ui/dist/Presence/Presence.js
var Presence_default = /*#__PURE__*/ (0, vue_exports.defineComponent)({
	name: "Presence",
	props: {
		present: {
			type: Boolean,
			required: true
		},
		forceMount: { type: Boolean }
	},
	slots: {},
	setup(props, { slots, expose }) {
		const { present, forceMount } = (0, vue_exports.toRefs)(props);
		const node = (0, vue_exports.ref)();
		const { isPresent } = usePresence(present, node);
		expose({ present: isPresent });
		let children = slots.default({ present: isPresent.value });
		children = renderSlotFragments(children || []);
		const instance = (0, vue_exports.getCurrentInstance)();
		if (children && children?.length > 1) {
			const componentName = instance?.parent?.type.name ? `<${instance.parent.type.name} />` : "component";
			throw new Error([
				`Detected an invalid children for \`${componentName}\` for  \`Presence\` component.`,
				"",
				"Note: Presence works similarly to `v-if` directly, but it waits for animation/transition to finished before unmounting. So it expect only one direct child of valid VNode type.",
				"You can apply a few solutions:",
				["Provide a single child element so that `presence` directive attach correctly.", "Ensure the first child is an actual element instead of a raw text node or comment node."].map((line) => `  - ${line}`).join("\n")
			].join("\n"));
		}
		return () => {
			if (forceMount.value || present.value || isPresent.value) return (0, vue_exports.h)(slots.default({ present: isPresent.value })[0], { ref: (v) => {
				const el = unrefElement(v);
				if (typeof el?.hasAttribute === "undefined") return el;
				if (el?.hasAttribute("data-reka-popper-content-wrapper")) node.value = el.firstElementChild;
				else node.value = el;
				return el;
			} });
			else return null;
		};
	}
});
// ../../node_modules/.pnpm/reka-ui@2.11.0_vue@3.5.47_typescript@6.0.3_/node_modules/reka-ui/dist/Progress/ProgressRoot.js
var DEFAULT_MAX = 100;
var [injectProgressRootContext, provideProgressRootContext] = /*#__PURE__*/ createContext("ProgressRoot");
var isNumber = (v) => typeof v === "number";
function validateValue(value, max) {
	if (isNullish(value) || isNumber(value) && !Number.isNaN(value) && value <= max && value >= 0) return value;
	console.error(`Invalid prop \`value\` of value \`${value}\` supplied to \`ProgressRoot\`. The \`value\` prop must be:
  - a positive number
  - less than the value passed to \`max\` (or ${DEFAULT_MAX} if no \`max\` prop is set)
  - \`null\`  or \`undefined\` if the progress is indeterminate.

Defaulting to \`null\`.`);
	return null;
}
function validateMax(max) {
	if (isNumber(max) && !Number.isNaN(max) && max > 0) return max;
	console.error(`Invalid prop \`max\` of value \`${max}\` supplied to \`ProgressRoot\`. Only numbers greater than 0 are valid max values. Defaulting to \`${DEFAULT_MAX}\`.`);
	return DEFAULT_MAX;
}
var ProgressRoot_default = /* @__PURE__ */ (0, vue_exports.defineComponent)({
	__name: "ProgressRoot",
	props: {
		modelValue: {
			type: [Number, null],
			required: false
		},
		max: {
			type: Number,
			required: false,
			default: DEFAULT_MAX
		},
		getValueLabel: {
			type: Function,
			required: false,
			default: (value, max) => isNumber(value) ? `${Math.round(value / max * DEFAULT_MAX)}%` : void 0
		},
		getValueText: {
			type: Function,
			required: false
		},
		asChild: {
			type: Boolean,
			required: false
		},
		as: {
			type: null,
			required: false
		}
	},
	emits: ["update:modelValue", "update:max"],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		useForwardExpose();
		const modelValue = useVModel(props, "modelValue", emit, { passive: props.modelValue === void 0 });
		const max = useVModel(props, "max", emit, { passive: props.max === void 0 });
		(0, vue_exports.watch)(() => modelValue.value, async (value) => {
			const correctedValue = validateValue(value, props.max);
			if (correctedValue !== value) {
				await (0, vue_exports.nextTick)();
				modelValue.value = correctedValue;
			}
		}, { immediate: true });
		(0, vue_exports.watch)(() => props.max, (newMax) => {
			const correctedMax = validateMax(props.max);
			if (correctedMax !== newMax) max.value = correctedMax;
		}, { immediate: true });
		const progressState = (0, vue_exports.computed)(() => {
			if (isNullish(modelValue.value)) return "indeterminate";
			if (modelValue.value === max.value) return "complete";
			return "loading";
		});
		provideProgressRootContext({
			modelValue,
			max,
			progressState
		});
		return (_ctx, _cache) => {
			return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)((0, vue_exports.unref)(Primitive), {
				"as-child": __props.asChild,
				as: __props.as,
				"aria-valuemax": (0, vue_exports.unref)(max),
				"aria-valuemin": 0,
				"aria-valuenow": isNumber((0, vue_exports.unref)(modelValue)) ? (0, vue_exports.unref)(modelValue) : void 0,
				"aria-valuetext": __props.getValueText?.((0, vue_exports.unref)(modelValue), (0, vue_exports.unref)(max)),
				"aria-label": __props.getValueLabel((0, vue_exports.unref)(modelValue), (0, vue_exports.unref)(max)),
				role: "progressbar",
				"data-state": progressState.value,
				"data-value": (0, vue_exports.unref)(modelValue) ?? void 0,
				"data-max": (0, vue_exports.unref)(max)
			}, {
				default: (0, vue_exports.withCtx)(() => [(0, vue_exports.renderSlot)(_ctx.$slots, "default", { modelValue: (0, vue_exports.unref)(modelValue) })]),
				_: 3
			}, 8, [
				"as-child",
				"as",
				"aria-valuemax",
				"aria-valuenow",
				"aria-valuetext",
				"aria-label",
				"data-state",
				"data-value",
				"data-max"
			]);
		};
	}
});
// ../../node_modules/.pnpm/reka-ui@2.11.0_vue@3.5.47_typescript@6.0.3_/node_modules/reka-ui/dist/Progress/ProgressIndicator.js
var ProgressIndicator_default = /* @__PURE__ */ (0, vue_exports.defineComponent)({
	__name: "ProgressIndicator",
	props: {
		asChild: {
			type: Boolean,
			required: false
		},
		as: {
			type: null,
			required: false
		}
	},
	setup(__props) {
		const props = __props;
		const rootContext = injectProgressRootContext();
		useForwardExpose();
		return (_ctx, _cache) => {
			return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)((0, vue_exports.unref)(Primitive), (0, vue_exports.mergeProps)(props, {
				"data-state": (0, vue_exports.unref)(rootContext).progressState.value,
				"data-value": (0, vue_exports.unref)(rootContext).modelValue?.value ?? void 0,
				"data-max": (0, vue_exports.unref)(rootContext).max.value
			}), {
				default: (0, vue_exports.withCtx)(() => [(0, vue_exports.renderSlot)(_ctx.$slots, "default")]),
				_: 3
			}, 16, [
				"data-state",
				"data-value",
				"data-max"
			]);
		};
	}
});
// ../../node_modules/.pnpm/reka-ui@2.11.0_vue@3.5.47_typescript@6.0.3_/node_modules/reka-ui/dist/Toast/ToastAnnounceExclude.js
var ToastAnnounceExclude_default = /* @__PURE__ */ (0, vue_exports.defineComponent)({
	__name: "ToastAnnounceExclude",
	props: {
		altText: {
			type: String,
			required: false
		},
		asChild: {
			type: Boolean,
			required: false
		},
		as: {
			type: null,
			required: false
		}
	},
	setup(__props) {
		return (_ctx, _cache) => {
			return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)((0, vue_exports.unref)(Primitive), {
				as: __props.as,
				"as-child": __props.asChild,
				"data-reka-toast-announce-exclude": "",
				"data-reka-toast-announce-alt": __props.altText || void 0
			}, {
				default: (0, vue_exports.withCtx)(() => [(0, vue_exports.renderSlot)(_ctx.$slots, "default")]),
				_: 3
			}, 8, [
				"as",
				"as-child",
				"data-reka-toast-announce-alt"
			]);
		};
	}
});
// ../../node_modules/.pnpm/reka-ui@2.11.0_vue@3.5.47_typescript@6.0.3_/node_modules/reka-ui/dist/Toast/ToastAnnounce.js
var ToastAnnounce_default = /* @__PURE__ */ (0, vue_exports.defineComponent)({
	__name: "ToastAnnounce",
	setup(__props) {
		const providerContext = injectToastProviderContext();
		const isAnnounced = useTimeout(1e3);
		const renderAnnounceText = (0, vue_exports.ref)(false);
		return (_ctx, _cache) => {
			return (0, vue_exports.unref)(isAnnounced) || renderAnnounceText.value ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)((0, vue_exports.unref)(VisuallyHidden_default), {
				key: 0,
				feature: "fully-hidden"
			}, {
				default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(providerContext).label.value) + " ", 1), (0, vue_exports.renderSlot)(_ctx.$slots, "default")]),
				_: 3
			})) : (0, vue_exports.createCommentVNode)("v-if", true);
		};
	}
});
// ../../node_modules/.pnpm/reka-ui@2.11.0_vue@3.5.47_typescript@6.0.3_/node_modules/reka-ui/dist/Toast/ToastPositioner.js
var [injectToastPositionerContext] = /*#__PURE__*/ createContext("ToastPositioner");
// ../../node_modules/.pnpm/reka-ui@2.11.0_vue@3.5.47_typescript@6.0.3_/node_modules/reka-ui/dist/Toast/ToastRootImpl.js
var [injectToastRootContext, provideToastRootContext] = /*#__PURE__*/ createContext("ToastRoot");
var ToastRootImpl_default = /* @__PURE__ */ (0, vue_exports.defineComponent)({
	inheritAttrs: false,
	__name: "ToastRootImpl",
	props: {
		type: {
			type: String,
			required: false
		},
		open: {
			type: Boolean,
			required: false,
			default: false
		},
		duration: {
			type: Number,
			required: false
		},
		toast: {
			type: Object,
			required: false
		},
		asChild: {
			type: Boolean,
			required: false
		},
		as: {
			type: null,
			required: false,
			default: "li"
		}
	},
	emits: [
		"close",
		"escapeKeyDown",
		"pause",
		"resume",
		"swipeStart",
		"swipeMove",
		"swipeCancel",
		"swipeEnd"
	],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emits = __emit;
		const { forwardRef, currentElement } = useForwardExpose();
		const { CollectionItem } = useCollection();
		const providerContext = injectToastProviderContext();
		const pointerStartRef = (0, vue_exports.ref)(null);
		const swipeDeltaRef = (0, vue_exports.ref)(null);
		const duration = (0, vue_exports.computed)(() => typeof props.duration === "number" ? props.duration : providerContext.duration.value);
		const closeTimerStartTimeRef = (0, vue_exports.ref)(0);
		const closeTimerRemainingTimeRef = (0, vue_exports.ref)(duration.value);
		const closeTimerRef = (0, vue_exports.ref)(0);
		const remainingTime = (0, vue_exports.ref)(duration.value);
		const remainingRaf = useRafFn(() => {
			const elapsedTime = Date.now() - closeTimerStartTimeRef.value;
			remainingTime.value = Math.max(closeTimerRemainingTimeRef.value - elapsedTime, 0);
		}, { fpsLimit: 60 });
		function handleClose(event) {
			const isNonPointerEvent = event?.pointerType === "";
			if (currentElement.value?.contains(getActiveElement()) && isNonPointerEvent) providerContext.viewport.value?.focus();
			if (isNonPointerEvent) providerContext.isClosePausedRef.value = false;
			emits("close");
		}
		const positionerContext = injectToastPositionerContext(null);
		const announceTextContent = (0, vue_exports.shallowRef)(null);
		(0, vue_exports.watch)([currentElement, () => props.toast?.updateKey], ([element]) => {
			announceTextContent.value = element ? getAnnounceTextContent(element) : null;
		}, {
			flush: "post",
			immediate: true
		});
		const stackEntry = /*#__PURE__*/ (0, vue_exports.reactive)({
			seq: 0,
			height: 0,
			open: props.open
		});
		const stack = (0, vue_exports.computed)(() => providerContext.getToastStack(stackEntry));
		function measureHeight() {
			const element = currentElement.value;
			if (!element) return;
			const previousHeight = element.style.height;
			element.style.height = "auto";
			stackEntry.height = element.offsetHeight;
			element.style.height = previousHeight;
		}
		useResizeObserver(currentElement, measureHeight);
		(0, vue_exports.watch)(() => props.toast?.updateKey, measureHeight, { flush: "post" });
		(0, vue_exports.watch)(() => props.open, (open, wasOpen) => {
			stackEntry.open = open;
			if (open && !wasOpen) providerContext.reopenToast(stackEntry);
		});
		if (props.type && !["foreground", "background"].includes(props.type)) throw new Error("Invalid prop `type` supplied to `Toast`. Expected `foreground | background`.");
		(0, vue_exports.watchEffect)((cleanupFn) => {
			const viewport = providerContext.viewport.value;
			if (viewport) {
				const handleResume = () => {
					closeTimerRemainingTimeRef.value;
					remainingRaf.resume();
					emits("resume");
				};
				const handlePause = () => {
					const elapsedTime = Date.now() - closeTimerStartTimeRef.value;
					closeTimerRemainingTimeRef.value = closeTimerRemainingTimeRef.value - elapsedTime;
					(void 0).clearTimeout(closeTimerRef.value);
					remainingRaf.pause();
					emits("pause");
				};
				viewport.addEventListener(VIEWPORT_PAUSE, handlePause);
				viewport.addEventListener(VIEWPORT_RESUME, handleResume);
				cleanupFn(() => {
					viewport.removeEventListener(VIEWPORT_PAUSE, handlePause);
					viewport.removeEventListener(VIEWPORT_RESUME, handleResume);
				});
			}
		});
		const restartKey = (0, vue_exports.computed)(() => props.toast ? providerContext.toastStore.getRestartKey(props.toast.id) : 0);
		(0, vue_exports.watch)([
			() => props.open,
			duration,
			restartKey
		], () => {
			closeTimerRemainingTimeRef.value = duration.value;
			if (props.open && !providerContext.isClosePausedRef.value) duration.value;
		}, { immediate: true });
		onKeyStroke("Escape", (event) => {
			emits("escapeKeyDown", event);
			if (!event.defaultPrevented) {
				providerContext.isFocusedToastEscapeKeyDownRef.value = true;
				handleClose();
			}
		});
		provideToastRootContext({
			onClose: handleClose,
			toast: (0, vue_exports.toRef)(props, "toast")
		});
		return (_ctx, _cache) => {
			return (0, vue_exports.openBlock)(), (0, vue_exports.createElementBlock)(vue_exports.Fragment, null, [announceTextContent.value ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(ToastAnnounce_default, {
				key: __props.toast?.updateKey ?? 0,
				role: "alert",
				"aria-live": __props.type === "foreground" ? "assertive" : "polite"
			}, {
				default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createCommentVNode)("\n      Render each chunk as its own text node so screen readers get the\n      natural pause break between nodes (see comment in utils.ts).\n      Interpolating the array directly with `{{ announceTextContent }}`\n      would route through Vue's `toDisplayString`, which JSON-stringifies\n      arrays — the live region would then announce literal `[`, quotes\n      and commas instead of the toast title and description.\n    "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createElementBlock)(vue_exports.Fragment, null, (0, vue_exports.renderList)(announceTextContent.value, (text, i) => {
					return (0, vue_exports.openBlock)(), (0, vue_exports.createElementBlock)(vue_exports.Fragment, { key: i }, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(text), 1)], 64);
				}), 128))]),
				_: 1
			}, 8, ["aria-live"])) : (0, vue_exports.createCommentVNode)("v-if", true), (0, vue_exports.unref)(providerContext).viewport.value || (0, vue_exports.unref)(positionerContext) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Teleport, {
				key: 1,
				to: (0, vue_exports.unref)(providerContext).viewport.value ?? "body",
				disabled: !!(0, vue_exports.unref)(positionerContext)
			}, [(0, vue_exports.createVNode)((0, vue_exports.unref)(CollectionItem), null, {
				default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)((0, vue_exports.unref)(Primitive), (0, vue_exports.mergeProps)({
					ref: (0, vue_exports.unref)(forwardRef),
					tabindex: "0"
				}, _ctx.$attrs, {
					as: __props.as,
					"as-child": __props.asChild,
					"data-state": __props.open ? "open" : "closed",
					"data-swipe-direction": (0, vue_exports.unref)(providerContext).swipeDirection.value,
					"data-status": __props.toast?.status,
					"data-expanded": (0, vue_exports.unref)(providerContext).expanded.value ? "" : void 0,
					"data-limited": stack.value.limited ? "" : void 0,
					inert: stack.value.limited || void 0,
					style: {
						...(0, vue_exports.unref)(providerContext).disableSwipe.value ? void 0 : {
							userSelect: "none",
							touchAction: "none"
						},
						"--reka-toast-index": stack.value.index,
						"--reka-toast-offset-y": `${stack.value.offsetY}px`,
						"--reka-toast-height": stackEntry.height ? `${stackEntry.height}px` : void 0
					},
					onPointerdown: _cache[0] || (_cache[0] = (0, vue_exports.withModifiers)((event) => {
						if ((0, vue_exports.unref)(providerContext).disableSwipe.value) return;
						pointerStartRef.value = {
							x: event.clientX,
							y: event.clientY
						};
					}, ["left"])),
					onPointermove: _cache[1] || (_cache[1] = (event) => {
						if ((0, vue_exports.unref)(providerContext).disableSwipe.value || !pointerStartRef.value) return;
						const x = event.clientX - pointerStartRef.value.x;
						const y = event.clientY - pointerStartRef.value.y;
						const hasSwipeMoveStarted = Boolean(swipeDeltaRef.value);
						const isHorizontalSwipe = ["left", "right"].includes((0, vue_exports.unref)(providerContext).swipeDirection.value);
						const clamp = ["left", "up"].includes((0, vue_exports.unref)(providerContext).swipeDirection.value) ? Math.min : Math.max;
						const clampedX = isHorizontalSwipe ? clamp(0, x) : 0;
						const clampedY = !isHorizontalSwipe ? clamp(0, y) : 0;
						const moveStartBuffer = event.pointerType === "touch" ? 10 : 2;
						const delta = {
							x: clampedX,
							y: clampedY
						};
						const eventDetail = {
							originalEvent: event,
							delta
						};
						if (hasSwipeMoveStarted) {
							swipeDeltaRef.value = delta;
							(0, vue_exports.unref)(handleAndDispatchCustomEvent)((0, vue_exports.unref)("toast.swipeMove"), (ev) => emits("swipeMove", ev), eventDetail);
						} else if ((0, vue_exports.unref)(isDeltaInDirection)(delta, (0, vue_exports.unref)(providerContext).swipeDirection.value, moveStartBuffer)) {
							swipeDeltaRef.value = delta;
							(0, vue_exports.unref)(handleAndDispatchCustomEvent)((0, vue_exports.unref)("toast.swipeStart"), (ev) => emits("swipeStart", ev), eventDetail);
							event.target.setPointerCapture(event.pointerId);
						} else if (Math.abs(x) > moveStartBuffer || Math.abs(y) > moveStartBuffer) pointerStartRef.value = null;
					}),
					onPointerup: _cache[2] || (_cache[2] = (event) => {
						if ((0, vue_exports.unref)(providerContext).disableSwipe.value) return;
						const delta = swipeDeltaRef.value;
						const target = event.target;
						if (target.hasPointerCapture(event.pointerId)) target.releasePointerCapture(event.pointerId);
						swipeDeltaRef.value = null;
						pointerStartRef.value = null;
						if (delta) {
							const toast = event.currentTarget;
							const eventDetail = {
								originalEvent: event,
								delta
							};
							if ((0, vue_exports.unref)(isDeltaInDirection)(delta, (0, vue_exports.unref)(providerContext).swipeDirection.value, (0, vue_exports.unref)(providerContext).swipeThreshold.value)) (0, vue_exports.unref)(handleAndDispatchCustomEvent)((0, vue_exports.unref)("toast.swipeEnd"), (ev) => emits("swipeEnd", ev), eventDetail);
							else (0, vue_exports.unref)(handleAndDispatchCustomEvent)((0, vue_exports.unref)("toast.swipeCancel"), (ev) => emits("swipeCancel", ev), eventDetail);
							toast?.addEventListener("click", (event$1) => event$1.preventDefault(), { once: true });
						}
					})
				}), {
					default: (0, vue_exports.withCtx)(() => [(0, vue_exports.renderSlot)(_ctx.$slots, "default", {
						remaining: remainingTime.value,
						duration: duration.value
					})]),
					_: 3
				}, 16, [
					"as",
					"as-child",
					"data-state",
					"data-swipe-direction",
					"data-status",
					"data-expanded",
					"data-limited",
					"inert",
					"style"
				])]),
				_: 3
			})], 8, ["to", "disabled"])) : (0, vue_exports.createCommentVNode)("v-if", true)], 64);
		};
	}
});
// ../../node_modules/.pnpm/reka-ui@2.11.0_vue@3.5.47_typescript@6.0.3_/node_modules/reka-ui/dist/Toast/ToastAction.js
var ToastAction_default = /* @__PURE__ */ (0, vue_exports.defineComponent)({
	__name: "ToastAction",
	props: {
		altText: {
			type: String,
			required: false
		},
		closeOnClick: {
			type: Boolean,
			required: false,
			default: true
		},
		asChild: {
			type: Boolean,
			required: false
		},
		as: {
			type: null,
			required: false,
			default: "button"
		}
	},
	setup(__props) {
		const props = __props;
		const rootContext = injectToastRootContext();
		const { forwardRef } = useForwardExpose();
		const slots = (0, vue_exports.useSlots)();
		const actionProps = (0, vue_exports.computed)(() => rootContext.toast.value?.actionProps);
		const isRendered = (0, vue_exports.computed)(() => !!slots.default || !rootContext.toast.value || !!actionProps.value);
		const altText = (0, vue_exports.computed)(() => props.altText ?? actionProps.value?.altText);
		if (isRendered.value && !altText.value) throw new Error("Missing prop `altText` expected on `ToastAction`");
		function handleClick(event) {
			actionProps.value?.onClick?.(event);
			if (actionProps.value?.closeOnClick ?? props.closeOnClick) rootContext.onClose(event);
		}
		return (_ctx, _cache) => {
			return isRendered.value && altText.value ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(ToastAnnounceExclude_default, {
				key: 0,
				"alt-text": altText.value,
				"as-child": ""
			}, {
				default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)((0, vue_exports.unref)(Primitive), {
					ref: (0, vue_exports.unref)(forwardRef),
					as: __props.as,
					"as-child": __props.asChild,
					type: __props.as === "button" ? "button" : void 0,
					onClick: handleClick
				}, {
					default: (0, vue_exports.withCtx)(() => [(0, vue_exports.renderSlot)(_ctx.$slots, "default", {}, () => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(actionProps.value?.label), 1)])]),
					_: 3
				}, 8, [
					"as",
					"as-child",
					"type"
				])]),
				_: 3
			}, 8, ["alt-text"])) : (0, vue_exports.createCommentVNode)("v-if", true);
		};
	}
});
// ../../node_modules/.pnpm/reka-ui@2.11.0_vue@3.5.47_typescript@6.0.3_/node_modules/reka-ui/dist/Toast/ToastClose.js
var ToastClose_default = /* @__PURE__ */ (0, vue_exports.defineComponent)({
	__name: "ToastClose",
	props: {
		asChild: {
			type: Boolean,
			required: false
		},
		as: {
			type: null,
			required: false,
			default: "button"
		}
	},
	setup(__props) {
		const props = __props;
		const rootContext = injectToastRootContext();
		const { forwardRef } = useForwardExpose();
		return (_ctx, _cache) => {
			return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(ToastAnnounceExclude_default, { "as-child": "" }, {
				default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)((0, vue_exports.unref)(Primitive), (0, vue_exports.mergeProps)(props, {
					ref: (0, vue_exports.unref)(forwardRef),
					type: __props.as === "button" ? "button" : void 0,
					onClick: (0, vue_exports.unref)(rootContext).onClose
				}), {
					default: (0, vue_exports.withCtx)(() => [(0, vue_exports.renderSlot)(_ctx.$slots, "default")]),
					_: 3
				}, 16, ["type", "onClick"])]),
				_: 3
			});
		};
	}
});
// ../../node_modules/.pnpm/reka-ui@2.11.0_vue@3.5.47_typescript@6.0.3_/node_modules/reka-ui/dist/Toast/ToastDescription.js
var ToastDescription_default = /* @__PURE__ */ (0, vue_exports.defineComponent)({
	__name: "ToastDescription",
	props: {
		asChild: {
			type: Boolean,
			required: false
		},
		as: {
			type: null,
			required: false
		}
	},
	setup(__props) {
		const props = __props;
		useForwardExpose();
		const rootContext = injectToastRootContext(null);
		return (_ctx, _cache) => {
			return _ctx.$slots.default || !(0, vue_exports.unref)(rootContext)?.toast.value || (0, vue_exports.unref)(rootContext).toast.value.description ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)((0, vue_exports.unref)(Primitive), (0, vue_exports.normalizeProps)((0, vue_exports.mergeProps)({ key: 0 }, props)), {
				default: (0, vue_exports.withCtx)(() => [(0, vue_exports.renderSlot)(_ctx.$slots, "default", {}, () => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(rootContext)?.toast.value?.description), 1)])]),
				_: 3
			}, 16)) : (0, vue_exports.createCommentVNode)("v-if", true);
		};
	}
});
// ../../node_modules/.pnpm/reka-ui@2.11.0_vue@3.5.47_typescript@6.0.3_/node_modules/reka-ui/dist/Toast/ToastRoot.js
var ToastRoot_default = /* @__PURE__ */ (0, vue_exports.defineComponent)({
	__name: "ToastRoot",
	props: {
		defaultOpen: {
			type: Boolean,
			required: false,
			default: true
		},
		forceMount: {
			type: Boolean,
			required: false
		},
		type: {
			type: String,
			required: false,
			default: "foreground"
		},
		open: {
			type: Boolean,
			required: false,
			default: void 0
		},
		duration: {
			type: Number,
			required: false
		},
		toast: {
			type: Object,
			required: false
		},
		asChild: {
			type: Boolean,
			required: false
		},
		as: {
			type: null,
			required: false,
			default: "li"
		}
	},
	emits: [
		"escapeKeyDown",
		"pause",
		"resume",
		"swipeStart",
		"swipeMove",
		"swipeCancel",
		"swipeEnd",
		"update:open"
	],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emits = __emit;
		const { forwardRef } = useForwardExpose();
		const open = useVModel(props, "open", emits, {
			defaultValue: props.defaultOpen,
			passive: props.open === void 0
		});
		const providerContext = injectToastProviderContext();
		const isOpen = (0, vue_exports.computed)(() => props.toast ? props.toast.open : open.value);
		const resolvedType = (0, vue_exports.computed)(() => props.toast?.type ?? props.type);
		const resolvedDuration = (0, vue_exports.computed)(() => props.toast?.status === "loading" ? Number.POSITIVE_INFINITY : props.toast?.duration ?? props.duration);
		function close() {
			if (props.toast) {
				providerContext.toastStore.close(props.toast.id);
				emits("update:open", false);
			} else open.value = false;
		}
		const isContentMounted = (0, vue_exports.ref)(false);
		(0, vue_exports.watch)([() => props.toast, isContentMounted], ([toast, mounted]) => {
			if (toast && !toast.open && !mounted) providerContext.toastStore.remove(toast.id);
		}, { immediate: true });
		return (_ctx, _cache) => {
			return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)((0, vue_exports.unref)(Presence_default), { present: __props.forceMount || isOpen.value }, {
				default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(ToastRootImpl_default, (0, vue_exports.mergeProps)({
					ref: (0, vue_exports.unref)(forwardRef),
					open: isOpen.value,
					type: resolvedType.value,
					as: __props.as,
					"as-child": __props.asChild,
					duration: resolvedDuration.value,
					toast: __props.toast
				}, _ctx.$attrs, {
					onVnodeMounted: _cache[0] || (_cache[0] = ($event) => isContentMounted.value = true),
					onVnodeUnmounted: _cache[1] || (_cache[1] = ($event) => isContentMounted.value = false),
					onClose: close,
					onPause: _cache[2] || (_cache[2] = ($event) => emits("pause")),
					onResume: _cache[3] || (_cache[3] = ($event) => emits("resume")),
					onEscapeKeyDown: _cache[4] || (_cache[4] = ($event) => emits("escapeKeyDown", $event)),
					onSwipeStart: _cache[5] || (_cache[5] = (event) => {
						emits("swipeStart", event);
						if (!event.defaultPrevented) event.currentTarget.setAttribute("data-swipe", "start");
					}),
					onSwipeMove: _cache[6] || (_cache[6] = (event) => {
						emits("swipeMove", event);
						if (!event.defaultPrevented) {
							const { x, y } = event.detail.delta;
							const target = event.currentTarget;
							target.setAttribute("data-swipe", "move");
							target.style.setProperty("--reka-toast-swipe-move-x", `${x}px`);
							target.style.setProperty("--reka-toast-swipe-move-y", `${y}px`);
						}
					}),
					onSwipeCancel: _cache[7] || (_cache[7] = (event) => {
						emits("swipeCancel", event);
						if (!event.defaultPrevented) {
							const target = event.currentTarget;
							target.setAttribute("data-swipe", "cancel");
							target.style.removeProperty("--reka-toast-swipe-move-x");
							target.style.removeProperty("--reka-toast-swipe-move-y");
							target.style.removeProperty("--reka-toast-swipe-end-x");
							target.style.removeProperty("--reka-toast-swipe-end-y");
						}
					}),
					onSwipeEnd: _cache[8] || (_cache[8] = (event) => {
						emits("swipeEnd", event);
						if (!event.defaultPrevented) {
							const { x, y } = event.detail.delta;
							const target = event.currentTarget;
							target.setAttribute("data-swipe", "end");
							target.style.removeProperty("--reka-toast-swipe-move-x");
							target.style.removeProperty("--reka-toast-swipe-move-y");
							target.style.setProperty("--reka-toast-swipe-end-x", `${x}px`);
							target.style.setProperty("--reka-toast-swipe-end-y", `${y}px`);
							close();
						}
					})
				}), {
					default: (0, vue_exports.withCtx)(({ remaining, duration: _duration }) => [(0, vue_exports.renderSlot)(_ctx.$slots, "default", {
						remaining,
						duration: _duration,
						open: isOpen.value
					})]),
					_: 3
				}, 16, [
					"open",
					"type",
					"as",
					"as-child",
					"duration",
					"toast"
				])]),
				_: 3
			}, 8, ["present"]);
		};
	}
});
// ../../node_modules/.pnpm/reka-ui@2.11.0_vue@3.5.47_typescript@6.0.3_/node_modules/reka-ui/dist/Toast/ToastTitle.js
var ToastTitle_default = /* @__PURE__ */ (0, vue_exports.defineComponent)({
	__name: "ToastTitle",
	props: {
		asChild: {
			type: Boolean,
			required: false
		},
		as: {
			type: null,
			required: false
		}
	},
	setup(__props) {
		const props = __props;
		useForwardExpose();
		const rootContext = injectToastRootContext(null);
		return (_ctx, _cache) => {
			return _ctx.$slots.default || !(0, vue_exports.unref)(rootContext)?.toast.value || (0, vue_exports.unref)(rootContext).toast.value.title ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)((0, vue_exports.unref)(Primitive), (0, vue_exports.normalizeProps)((0, vue_exports.mergeProps)({ key: 0 }, props)), {
				default: (0, vue_exports.withCtx)(() => [(0, vue_exports.renderSlot)(_ctx.$slots, "default", {}, () => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(rootContext)?.toast.value?.title), 1)])]),
				_: 3
			}, 16)) : (0, vue_exports.createCommentVNode)("v-if", true);
		};
	}
});
// ../../node_modules/.pnpm/ohash@2.0.12/node_modules/ohash/dist/utils/index.mjs
var PROTO_KEY = "__proto__";
function diff(obj1, obj2) {
	const diffs = [];
	_diff(obj1, obj2, "", diffs);
	return diffs;
}
function _diff(v1, v2, key, out) {
	if (v1 === v2) return;
	const leaf1 = v1 === null || typeof v1 !== "object";
	const leaf2 = v2 === null || typeof v2 !== "object";
	if (!leaf1 && !leaf2) {
		const entries1 = _entries(v1);
		const entries2 = _entries(v2);
		for (const [k, child1] of entries1) {
			const childKey = key ? `${key}.${k}` : k;
			if (entries2.has(k)) _diff(child1, entries2.get(k), childKey, out);
			else out.push(new DiffEntry(childKey, "removed", void 0, _toHashedObject(child1, childKey)));
		}
		for (const [k, child2] of entries2) {
			if (entries1.has(k)) continue;
			const childKey = key ? `${key}.${k}` : k;
			out.push(new DiffEntry(childKey, "added", _toHashedObject(child2, childKey)));
		}
		return;
	}
	if (_hasKeys(v1, leaf1) || _hasKeys(v2, leaf2)) return;
	const node1 = _emptyOrLeafNode(v1, key, leaf1);
	const node2 = _emptyOrLeafNode(v2, key, leaf2);
	if (node1.hash !== node2.hash) out.push(new DiffEntry(key, "changed", node2, node1));
}
function _entries(value) {
	const entries = /* @__PURE__ */ new Map();
	for (const key in value) if (key !== PROTO_KEY) entries.set(key, value[key]);
	return entries;
}
function _hasKeys(value, isLeaf) {
	if (isLeaf) return false;
	for (const key in value) if (key !== PROTO_KEY) return true;
	return false;
}
function _emptyOrLeafNode(value, key, isLeaf) {
	return isLeaf ? new DiffHashedObject(key, value, _leafHash(value)) : new DiffHashedObject(key, value, "{}", Object.create(null));
}
function _toHashedObject(obj, key = "") {
	if (obj === null || typeof obj !== "object") return new DiffHashedObject(key, obj, _leafHash(obj));
	const props = Object.create(null);
	const hashes = [];
	for (const _key in obj) {
		if (_key === PROTO_KEY) continue;
		const child = _toHashedObject(obj[_key], key ? `${key}.${_key}` : _key);
		props[_key] = child;
		hashes.push(child.hash);
	}
	return new DiffHashedObject(key, obj, `{${hashes.join(":")}}`, props);
}
function _leafHash(value) {
	switch (typeof value) {
		case "string": return `'${value}'`;
		case "number":
		case "boolean": return "" + value;
		case "bigint": return `${value}n`;
		default: return serialize(value);
	}
}
var DiffEntry = class {
	key;
	type;
	newValue;
	oldValue;
	constructor(key, type, newValue, oldValue) {
		this.key = key;
		this.type = type;
		this.newValue = newValue;
		this.oldValue = oldValue;
	}
	toString() {
		return this.toJSON();
	}
	toJSON() {
		switch (this.type) {
			case "added": return `Added   \`${this.key}\``;
			case "removed": return `Removed \`${this.key}\``;
			case "changed": return `Changed \`${this.key}\` from \`${this.oldValue?.toString() || "-"}\` to \`${this.newValue?.toString()}\``;
		}
	}
};
var DiffHashedObject = class {
	key;
	value;
	hash;
	props;
	constructor(key, value, hash, props) {
		this.key = key;
		this.value = value;
		this.hash = hash;
		this.props = props;
	}
	toString() {
		if (this.props) return `{${Object.keys(this.props).join(",")}}`;
		else return JSON.stringify(this.value);
	}
	toJSON() {
		const k = this.key || ".";
		if (this.props) return `${k}({${Object.keys(this.props).join(",")}})`;
		return `${k}(${this.value})`;
	}
};
// ../../node_modules/.pnpm/@nuxt+ui@4.13.1_0a2d12752ee42cec88d0a9178a620b40/node_modules/@nuxt/ui/dist/runtime/components/Icon.vue
var _sfc_main$7 = {
	__name: "UIcon",
	__ssrInlineRender: true,
	props: {
		name: {
			type: null,
			required: true
		},
		mode: {
			type: String,
			required: false
		},
		size: {
			type: [String, Number],
			required: false
		},
		customize: {
			type: [
				Function,
				Boolean,
				null
			],
			required: false
		}
	},
	setup(__props) {
		const props = __props;
		const iconProps = useForwardProps$1((0, vue_exports.computed)(() => ({
			mode: props.mode,
			size: props.size,
			customize: props.customize
		})));
		return (_ctx, _push, _parent, _attrs) => {
			if (typeof __props.name === "string") _push((0, server_renderer_exports.ssrRenderComponent)((0, vue_exports.unref)(components_default), (0, vue_exports.mergeProps)({ name: __props.name }, (0, vue_exports.unref)(iconProps), _attrs), null, _parent));
			else if (!(0, vue_exports.unref)(isUnsafeComponent)(__props.name)) (0, server_renderer_exports.ssrRenderVNode)(_push, (0, vue_exports.createVNode)((0, vue_exports.resolveDynamicComponent)(__props.name), _attrs, null), _parent);
			else _push(`<!---->`);
		};
	}
};
var _sfc_setup$7 = _sfc_main$7.setup;
_sfc_main$7.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("../../../node_modules/.pnpm/@nuxt+ui@4.13.1_0a2d12752ee42cec88d0a9178a620b40/node_modules/@nuxt/ui/dist/runtime/components/Icon.vue");
	return _sfc_setup$7 ? _sfc_setup$7(props, ctx) : void 0;
};
// ../../node_modules/.pnpm/@nuxt+ui@4.13.1_0a2d12752ee42cec88d0a9178a620b40/node_modules/@nuxt/ui/dist/runtime/composables/useAvatarGroup.js
var avatarGroupInjectionKey = Symbol("nuxt-ui.avatar-group");
function useAvatarGroup(props) {
	const avatarGroup = (0, vue_exports.inject)(avatarGroupInjectionKey, void 0);
	const size = (0, vue_exports.computed)(() => props.size ?? avatarGroup?.value.size);
	const color = (0, vue_exports.computed)(() => props.color ?? avatarGroup?.value.color);
	(0, vue_exports.provide)(avatarGroupInjectionKey, (0, vue_exports.computed)(() => ({
		size: size.value,
		color: color.value
	})));
	return {
		size,
		color
	};
}
// virtual:nuxt:%23build%2Fui%2Fchip.ts
var virtual_nuxt__23build_2Fui_2Fchip_default = {
	"slots": {
		"root": "relative inline-flex items-center justify-center shrink-0",
		"base": "rounded-full ring ring-bg flex items-center justify-center text-inverted font-medium whitespace-nowrap"
	},
	"variants": {
		"color": {
			"primary": "bg-primary",
			"neutral": "bg-inverted",
			"warning": "bg-warning",
			"error": "bg-error",
			"success": "bg-success"
		},
		"size": {
			"3xs": "h-[4px] min-w-[4px] text-[4px]",
			"2xs": "h-[5px] min-w-[5px] text-[5px]",
			"xs": "h-[6px] min-w-[6px] text-[6px]",
			"sm": "h-[7px] min-w-[7px] text-[7px]",
			"md": "h-[8px] min-w-[8px] text-[8px]",
			"lg": "h-[9px] min-w-[9px] text-[9px]",
			"xl": "h-[10px] min-w-[10px] text-[10px]",
			"2xl": "h-[11px] min-w-[11px] text-[11px]",
			"3xl": "h-[12px] min-w-[12px] text-[12px]"
		},
		"position": {
			"top-right": "top-0 right-0",
			"bottom-right": "bottom-0 right-0",
			"top-left": "top-0 left-0",
			"bottom-left": "bottom-0 left-0"
		},
		"inset": { "false": "" },
		"standalone": { "false": "absolute" }
	},
	"compoundVariants": [
		{
			"position": "top-right",
			"inset": false,
			"class": "-translate-y-1/2 translate-x-1/2 transform"
		},
		{
			"position": "bottom-right",
			"inset": false,
			"class": "translate-y-1/2 translate-x-1/2 transform"
		},
		{
			"position": "top-left",
			"inset": false,
			"class": "-translate-y-1/2 -translate-x-1/2 transform"
		},
		{
			"position": "bottom-left",
			"inset": false,
			"class": "translate-y-1/2 -translate-x-1/2 transform"
		}
	],
	"defaultVariants": {
		"size": "md",
		"color": "primary",
		"position": "top-right"
	}
};
// ../../node_modules/.pnpm/@nuxt+ui@4.13.1_0a2d12752ee42cec88d0a9178a620b40/node_modules/@nuxt/ui/dist/runtime/components/Chip.vue
var _sfc_main$6 = /*@__PURE__*/ Object.assign({ inheritAttrs: false }, {
	__name: "UChip",
	__ssrInlineRender: true,
	props: /*@__PURE__*/ (0, vue_exports.mergeModels)({
		as: {
			type: null,
			required: false
		},
		text: {
			type: [String, Number],
			required: false
		},
		color: {
			type: null,
			required: false
		},
		size: {
			type: null,
			required: false
		},
		position: {
			type: null,
			required: false
		},
		inset: {
			type: Boolean,
			required: false,
			default: false
		},
		standalone: {
			type: Boolean,
			required: false,
			default: false
		},
		class: {
			type: null,
			required: false
		},
		ui: {
			type: Object,
			required: false
		}
	}, {
		"show": {
			type: Boolean,
			default: true
		},
		"showModifiers": {}
	}),
	emits: ["update:show"],
	setup(__props) {
		const _props = __props;
		const props = useComponentProps("chip", _props);
		const show = (0, vue_exports.useModel)(__props, "show", {
			type: Boolean,
			default: true
		});
		const { size } = useAvatarGroup(_props);
		const appConfig = useAppConfig();
		const ui = (0, vue_exports.computed)(() => tv({
			extend: virtual_nuxt__23build_2Fui_2Fchip_default,
			...appConfig.ui?.chip || {}
		})({
			color: props.color,
			size: size.value ?? props.size,
			position: props.position,
			inset: props.inset,
			standalone: props.standalone
		}));
		return (_ctx, _push, _parent, _attrs) => {
			_push((0, server_renderer_exports.ssrRenderComponent)((0, vue_exports.unref)(Primitive), (0, vue_exports.mergeProps)({
				as: (0, vue_exports.unref)(props).as,
				"data-slot": _ctx.$attrs["data-slot"] ?? "root",
				class: ui.value.root({ class: [(0, vue_exports.unref)(props).ui?.root, (0, vue_exports.unref)(props).class] })
			}, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)((0, vue_exports.unref)(Slot), {
							..._ctx.$attrs,
							"data-slot": void 0
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) (0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "default", {}, null, _push, _parent, _scopeId);
								else return [(0, vue_exports.renderSlot)(_ctx.$slots, "default")];
							}),
							_: 3
						}, _parent, _scopeId));
						if (show.value) {
							_push(`<span data-slot="base" class="${(0, server_renderer_exports.ssrRenderClass)(ui.value.base({ class: (0, vue_exports.unref)(props).ui?.base }))}"${_scopeId}>`);
							(0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "content", {}, () => {
								_push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(props).text)}`);
							}, _push, _parent, _scopeId);
							_push(`</span>`);
						} else _push(`<!---->`);
					} else return [(0, vue_exports.createVNode)((0, vue_exports.unref)(Slot), {
						..._ctx.$attrs,
						"data-slot": void 0
					}, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.renderSlot)(_ctx.$slots, "default")]),
						_: 3
					}, 16), show.value ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
						key: 0,
						"data-slot": "base",
						class: ui.value.base({ class: (0, vue_exports.unref)(props).ui?.base })
					}, [(0, vue_exports.renderSlot)(_ctx.$slots, "content", {}, () => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(props).text), 1)])], 2)) : (0, vue_exports.createCommentVNode)("", true)];
				}),
				_: 3
			}, _parent));
		};
	}
});
var _sfc_setup$6 = _sfc_main$6.setup;
_sfc_main$6.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("../../../node_modules/.pnpm/@nuxt+ui@4.13.1_0a2d12752ee42cec88d0a9178a620b40/node_modules/@nuxt/ui/dist/runtime/components/Chip.vue");
	return _sfc_setup$6 ? _sfc_setup$6(props, ctx) : void 0;
};
// virtual:nuxt:%23build%2Fui%2Favatar.ts
var virtual_nuxt__23build_2Fui_2Favatar_default = {
	"slots": {
		"root": "inline-flex items-center justify-center shrink-0 select-none rounded-full align-middle",
		"image": "h-full w-full rounded-[inherit] object-cover",
		"fallback": "font-medium truncate",
		"icon": "shrink-0"
	},
	"variants": {
		"color": {
			"primary": {
				"root": "bg-primary/10",
				"fallback": "text-primary",
				"icon": "text-primary"
			},
			"neutral": {
				"root": "bg-elevated",
				"fallback": "text-muted",
				"icon": "text-muted"
			},
			"warning": {
				"root": "bg-warning/10",
				"fallback": "text-warning",
				"icon": "text-warning"
			},
			"error": {
				"root": "bg-error/10",
				"fallback": "text-error",
				"icon": "text-error"
			},
			"success": {
				"root": "bg-success/10",
				"fallback": "text-success",
				"icon": "text-success"
			}
		},
		"size": {
			"3xs": { "root": "size-4 text-[8px]" },
			"2xs": { "root": "size-5 text-[10px]" },
			"xs": { "root": "size-6 text-xs" },
			"sm": { "root": "size-7 text-sm" },
			"md": { "root": "size-8 text-base" },
			"lg": { "root": "size-9 text-lg" },
			"xl": { "root": "size-10 text-xl" },
			"2xl": { "root": "size-11 text-[22px]" },
			"3xl": { "root": "size-12 text-2xl" }
		}
	},
	"defaultVariants": {
		"size": "md",
		"color": "neutral"
	}
};
// ../../node_modules/.pnpm/@nuxt+ui@4.13.1_0a2d12752ee42cec88d0a9178a620b40/node_modules/@nuxt/ui/dist/runtime/components/Avatar.vue
var _sfc_main$5 = /*@__PURE__*/ Object.assign({ inheritAttrs: false }, {
	__name: "UAvatar",
	__ssrInlineRender: true,
	props: {
		as: {
			type: null,
			required: false
		},
		src: {
			type: String,
			required: false
		},
		alt: {
			type: String,
			required: false
		},
		icon: {
			type: null,
			required: false
		},
		text: {
			type: String,
			required: false
		},
		size: {
			type: null,
			required: false
		},
		color: {
			type: null,
			required: false
		},
		chip: {
			type: [Boolean, Object],
			required: false
		},
		class: {
			type: null,
			required: false
		},
		style: {
			type: null,
			required: false
		},
		ui: {
			type: Object,
			required: false
		}
	},
	setup(__props) {
		const _props = __props;
		const props = useComponentProps("avatar", _props);
		const as = (0, vue_exports.computed)(() => resolveAs(props.as, { root: "span" }));
		const fallback = (0, vue_exports.computed)(() => props.text || (props.alt || "").split(" ").map((word) => word.charAt(0)).join("").substring(0, 2));
		const appConfig = useAppConfig();
		const { size, color } = useAvatarGroup(_props);
		const ui = (0, vue_exports.computed)(() => tv({
			extend: virtual_nuxt__23build_2Fui_2Favatar_default,
			...appConfig.ui?.avatar || {}
		})({
			size: size.value ?? props.size,
			color: color.value ?? props.color
		}));
		const rootClass = (0, vue_exports.computed)(() => ui.value.root({ class: [props.ui?.root, props.class] }));
		const sizePx = (0, vue_exports.computed)(() => {
			const sizeClass = (rootClass.value || "").split(" ").find((c) => /^size-\d+$/.test(c));
			if (sizeClass) {
				const num = Number.parseFloat(sizeClass.split("-")[1] ?? "");
				if (!Number.isNaN(num)) return num * 4;
			}
			return null;
		});
		const error = (0, vue_exports.ref)(false);
		(0, vue_exports.watch)(() => props.src, () => {
			if (error.value) error.value = false;
		});
		function onError() {
			error.value = true;
		}
		return (_ctx, _push, _parent, _attrs) => {
			(0, server_renderer_exports.ssrRenderVNode)(_push, (0, vue_exports.createVNode)((0, vue_exports.resolveDynamicComponent)((0, vue_exports.unref)(props).chip ? _sfc_main$6 : (0, vue_exports.unref)(Primitive)), (0, vue_exports.mergeProps)({ as: as.value.root }, (0, vue_exports.unref)(props).chip ? typeof (0, vue_exports.unref)(props).chip === "object" ? {
				inset: true,
				...(0, vue_exports.unref)(props).chip
			} : { inset: true } : {}, {
				"data-slot": _ctx.$attrs["data-slot"] ?? "root",
				class: rootClass.value,
				style: (0, vue_exports.unref)(props).style
			}, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						if ((0, vue_exports.unref)(props).src && !error.value) (0, server_renderer_exports.ssrRenderVNode)(_push, (0, vue_exports.createVNode)((0, vue_exports.resolveDynamicComponent)(as.value.img || (0, vue_exports.unref)("img")), (0, vue_exports.mergeProps)({
							src: (0, vue_exports.unref)(props).src,
							alt: (0, vue_exports.unref)(props).alt,
							width: sizePx.value,
							height: sizePx.value
						}, _ctx.$attrs, {
							"data-slot": "image",
							class: ui.value.image({ class: (0, vue_exports.unref)(props).ui?.image }),
							onError
						}), null), _parent, _scopeId);
						else _push((0, server_renderer_exports.ssrRenderComponent)((0, vue_exports.unref)(Slot), {
							..._ctx.$attrs,
							"data-slot": void 0
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) (0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "default", {}, () => {
									if ((0, vue_exports.unref)(props).icon) _push((0, server_renderer_exports.ssrRenderComponent)(_sfc_main$7, {
										name: (0, vue_exports.unref)(props).icon,
										"data-slot": "icon",
										class: ui.value.icon({ class: (0, vue_exports.unref)(props).ui?.icon })
									}, null, _parent, _scopeId));
									else _push(`<span data-slot="fallback" class="${(0, server_renderer_exports.ssrRenderClass)(ui.value.fallback({ class: (0, vue_exports.unref)(props).ui?.fallback }))}"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(fallback.value || "\xA0")}</span>`);
								}, _push, _parent, _scopeId);
								else return [(0, vue_exports.renderSlot)(_ctx.$slots, "default", {}, () => [(0, vue_exports.unref)(props).icon ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(_sfc_main$7, {
									key: 0,
									name: (0, vue_exports.unref)(props).icon,
									"data-slot": "icon",
									class: ui.value.icon({ class: (0, vue_exports.unref)(props).ui?.icon })
								}, null, 8, ["name", "class"])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
									key: 1,
									"data-slot": "fallback",
									class: ui.value.fallback({ class: (0, vue_exports.unref)(props).ui?.fallback })
								}, (0, vue_exports.toDisplayString)(fallback.value || "\xA0"), 3))])];
							}),
							_: 3
						}, _parent, _scopeId));
					} else return [(0, vue_exports.unref)(props).src && !error.value ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)((0, vue_exports.resolveDynamicComponent)(as.value.img || (0, vue_exports.unref)("img")), (0, vue_exports.mergeProps)({
						key: 0,
						src: (0, vue_exports.unref)(props).src,
						alt: (0, vue_exports.unref)(props).alt,
						width: sizePx.value,
						height: sizePx.value
					}, _ctx.$attrs, {
						"data-slot": "image",
						class: ui.value.image({ class: (0, vue_exports.unref)(props).ui?.image }),
						onError
					}), null, 16, [
						"src",
						"alt",
						"width",
						"height",
						"class"
					])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)((0, vue_exports.unref)(Slot), (0, vue_exports.mergeProps)({ key: 1 }, {
						..._ctx.$attrs,
						"data-slot": void 0
					}), {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.renderSlot)(_ctx.$slots, "default", {}, () => [(0, vue_exports.unref)(props).icon ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(_sfc_main$7, {
							key: 0,
							name: (0, vue_exports.unref)(props).icon,
							"data-slot": "icon",
							class: ui.value.icon({ class: (0, vue_exports.unref)(props).ui?.icon })
						}, null, 8, ["name", "class"])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
							key: 1,
							"data-slot": "fallback",
							class: ui.value.fallback({ class: (0, vue_exports.unref)(props).ui?.fallback })
						}, (0, vue_exports.toDisplayString)(fallback.value || "\xA0"), 3))])]),
						_: 3
					}, 16))];
				}),
				_: 3
			}), _parent);
		};
	}
});
var _sfc_setup$5 = _sfc_main$5.setup;
_sfc_main$5.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("../../../node_modules/.pnpm/@nuxt+ui@4.13.1_0a2d12752ee42cec88d0a9178a620b40/node_modules/@nuxt/ui/dist/runtime/components/Avatar.vue");
	return _sfc_setup$5 ? _sfc_setup$5(props, ctx) : void 0;
};
// ../../node_modules/.pnpm/@nuxt+ui@4.13.1_0a2d12752ee42cec88d0a9178a620b40/node_modules/@nuxt/ui/dist/runtime/composables/useComponentIcons.js
function useComponentIcons(componentProps) {
	const appConfig = useAppConfig();
	const props = (0, vue_exports.computed)(() => (0, vue_exports.toValue)(componentProps));
	const isLeading = (0, vue_exports.computed)(() => props.value.icon && props.value.leading || props.value.icon && !props.value.trailing || props.value.loading && !props.value.trailing || !!props.value.leadingIcon);
	return {
		isLeading,
		isTrailing: (0, vue_exports.computed)(() => props.value.icon && props.value.trailing || props.value.loading && props.value.trailing && !isLeading.value || !!props.value.trailingIcon && props.value.trailing !== false),
		leadingIconName: (0, vue_exports.computed)(() => {
			if (props.value.loading) return props.value.loadingIcon || appConfig.ui.icons.loading;
			return props.value.leadingIcon || props.value.icon;
		}),
		trailingIconName: (0, vue_exports.computed)(() => {
			if (props.value.loading && !isLeading.value) return props.value.loadingIcon || appConfig.ui.icons.loading;
			return props.value.trailingIcon || props.value.icon;
		})
	};
}
// ../../node_modules/.pnpm/@nuxt+ui@4.13.1_0a2d12752ee42cec88d0a9178a620b40/node_modules/@nuxt/ui/dist/runtime/composables/useFieldGroup.js
var fieldGroupInjectionKey = Symbol("nuxt-ui.field-group");
function useFieldGroup(props) {
	const fieldGroup = (0, vue_exports.inject)(fieldGroupInjectionKey, void 0);
	return {
		orientation: (0, vue_exports.computed)(() => fieldGroup?.value.orientation),
		size: (0, vue_exports.computed)(() => props?.size ?? fieldGroup?.value.size)
	};
}
(0, vue_exports.defineComponent)({
	name: "FieldGroupReset",
	setup(_, { slots }) {
		(0, vue_exports.provide)(fieldGroupInjectionKey, (0, vue_exports.computed)(() => ({
			size: void 0,
			orientation: void 0
		})));
		return () => slots.default?.();
	}
});
// ../../node_modules/.pnpm/@nuxt+ui@4.13.1_0a2d12752ee42cec88d0a9178a620b40/node_modules/@nuxt/ui/dist/runtime/composables/useFormField.js
var formLoadingInjectionKey = Symbol("nuxt-ui.form-loading");
// ../../node_modules/.pnpm/@nuxt+ui@4.13.1_0a2d12752ee42cec88d0a9178a620b40/node_modules/@nuxt/ui/dist/runtime/utils/link-keys.js
var linkKeys = [
	"active",
	"activeClass",
	"ariaCurrentValue",
	"as",
	"disabled",
	"download",
	"exact",
	"exactActiveClass",
	"exactHash",
	"exactQuery",
	"external",
	"form",
	"formaction",
	"formenctype",
	"formmethod",
	"formnovalidate",
	"formtarget",
	"href",
	"hreflang",
	"inactiveClass",
	"locale",
	"media",
	"noPrefetch",
	"noRel",
	"onClick",
	"ping",
	"prefetch",
	"prefetchOn",
	"prefetchedClass",
	"referrerpolicy",
	"rel",
	"replace",
	"target",
	"title",
	"to",
	"trailingSlash",
	"type",
	"viewTransition"
];
new Set(linkKeys);
var LinkSlot = (props, { attrs, slots }) => {
	const children = slots.default?.({
		...attrs,
		as: props.as,
		type: props.type,
		disabled: props.disabled,
		active: props.active ?? false,
		isExternal: false
	});
	return children?.length === 1 ? children[0] : children;
};
LinkSlot.props = [
	"as",
	"type",
	"disabled",
	"active",
	"custom"
];
LinkSlot.inheritAttrs = false;
function isPartiallyEqual(item1, item2) {
	const diffedKeys = diff(item1, item2).reduce((filtered, q) => {
		if (q.type === "added") filtered.add(q.key);
		return filtered;
	}, /* @__PURE__ */ new Set());
	const item1Filtered = Object.fromEntries(Object.entries(item1).filter(([key]) => !diffedKeys.has(key)));
	const item2Filtered = Object.fromEntries(Object.entries(item2).filter(([key]) => !diffedKeys.has(key)));
	return isEqual(item1Filtered, item2Filtered);
}
// ../../node_modules/.pnpm/@nuxt+ui@4.13.1_0a2d12752ee42cec88d0a9178a620b40/node_modules/@nuxt/ui/dist/runtime/components/LinkBase.vue
var _sfc_main$4 = {
	__name: "ULinkBase",
	__ssrInlineRender: true,
	props: {
		as: {
			type: String,
			required: false,
			default: "button"
		},
		type: {
			type: String,
			required: false,
			default: "button"
		},
		disabled: {
			type: Boolean,
			required: false
		},
		onClick: {
			type: [Function, Array],
			required: false
		},
		href: {
			type: [String, null],
			required: false
		},
		navigate: {
			type: Function,
			required: false
		},
		target: {
			type: [
				String,
				Object,
				null
			],
			required: false
		},
		rel: {
			type: [
				String,
				Object,
				null
			],
			required: false
		},
		active: {
			type: Boolean,
			required: false
		},
		isExternal: {
			type: Boolean,
			required: false
		}
	},
	setup(__props) {
		const props = __props;
		function onClickWrapper(e) {
			if (props.disabled) {
				e.stopPropagation();
				e.preventDefault();
				return;
			}
			const results = [];
			if (props.onClick) for (const onClick of Array.isArray(props.onClick) ? props.onClick : [props.onClick]) results.push(onClick(e));
			if (props.href && props.navigate && !props.isExternal) props.navigate(e);
			return Promise.all(results);
		}
		return (_ctx, _push, _parent, _attrs) => {
			_push((0, server_renderer_exports.ssrRenderComponent)((0, vue_exports.unref)(Primitive), (0, vue_exports.mergeProps)(__props.href ? {
				"as": "a",
				"href": __props.disabled ? void 0 : __props.href,
				"aria-disabled": __props.disabled ? "true" : void 0,
				"role": __props.disabled ? "link" : void 0,
				"tabindex": __props.disabled ? -1 : void 0
			} : __props.as === "button" || (0, vue_exports.unref)(isUnsafeAs)(__props.as) ? {
				as: "button",
				type: __props.type,
				disabled: __props.disabled
			} : { as: __props.as }, {
				rel: __props.rel,
				target: __props.target,
				onClick: onClickWrapper
			}, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) (0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "default", {}, null, _push, _parent, _scopeId);
					else return [(0, vue_exports.renderSlot)(_ctx.$slots, "default")];
				}),
				_: 3
			}, _parent));
		};
	}
};
var _sfc_setup$4 = _sfc_main$4.setup;
_sfc_main$4.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("../../../node_modules/.pnpm/@nuxt+ui@4.13.1_0a2d12752ee42cec88d0a9178a620b40/node_modules/@nuxt/ui/dist/runtime/components/LinkBase.vue");
	return _sfc_setup$4 ? _sfc_setup$4(props, ctx) : void 0;
};
// virtual:nuxt:%23build%2Fui%2Flink.ts
var virtual_nuxt__23build_2Fui_2Flink_default = {
	"base": "outline-primary/25 focus-visible:outline-3 rounded-md",
	"variants": {
		"active": {
			"true": "text-primary",
			"false": "text-muted"
		},
		"disabled": { "true": "cursor-not-allowed opacity-75" }
	},
	"compoundVariants": [{
		"active": false,
		"disabled": false,
		"class": ["hover:text-default", "transition-colors"]
	}]
};
// ../../node_modules/.pnpm/@nuxt+ui@4.13.1_0a2d12752ee42cec88d0a9178a620b40/node_modules/@nuxt/ui/dist/runtime/components/Link.vue
var _sfc_main$3 = /*@__PURE__*/ Object.assign({ inheritAttrs: false }, {
	__name: "ULink",
	__ssrInlineRender: true,
	props: {
		as: {
			type: null,
			required: false,
			default: "button"
		},
		type: {
			type: null,
			required: false,
			default: "button"
		},
		disabled: {
			type: Boolean,
			required: false
		},
		active: {
			type: Boolean,
			required: false,
			default: void 0
		},
		exact: {
			type: Boolean,
			required: false
		},
		exactQuery: {
			type: [Boolean, String],
			required: false
		},
		exactHash: {
			type: Boolean,
			required: false
		},
		inactiveClass: {
			type: String,
			required: false
		},
		custom: {
			type: Boolean,
			required: false
		},
		raw: {
			type: Boolean,
			required: false
		},
		locale: {
			type: [Boolean, String],
			required: false,
			default: void 0
		},
		class: {
			type: null,
			required: false
		},
		to: {
			type: null,
			required: false
		},
		href: {
			type: null,
			required: false
		},
		external: {
			type: Boolean,
			required: false
		},
		target: {
			type: [
				String,
				Object,
				null
			],
			required: false
		},
		rel: {
			type: [
				String,
				Object,
				null
			],
			required: false
		},
		noRel: {
			type: Boolean,
			required: false
		},
		prefetchedClass: {
			type: String,
			required: false
		},
		prefetch: {
			type: Boolean,
			required: false
		},
		prefetchOn: {
			type: [String, Object],
			required: false
		},
		noPrefetch: {
			type: Boolean,
			required: false
		},
		trailingSlash: {
			type: String,
			required: false
		},
		activeClass: {
			type: String,
			required: false
		},
		exactActiveClass: {
			type: String,
			required: false
		},
		ariaCurrentValue: {
			type: String,
			required: false,
			default: "page"
		},
		viewTransition: {
			type: Boolean,
			required: false
		},
		replace: {
			type: Boolean,
			required: false
		}
	},
	setup(__props) {
		const props = __props;
		const route = useRoute();
		const appConfig = useAppConfig();
		const nuxtApp = useNuxtApp();
		const nuxtLinkProps = useForwardProps$1((0, vue_exports.computed)(() => omit(props, [
			"as",
			"type",
			"disabled",
			"active",
			"exact",
			"exactQuery",
			"exactHash",
			"activeClass",
			"inactiveClass",
			"to",
			"href",
			"raw",
			"custom",
			"locale",
			"class"
		])));
		const ui = (0, vue_exports.computed)(() => tv({
			extend: virtual_nuxt__23build_2Fui_2Flink_default,
			...defu({ variants: { active: {
				true: mergeClasses(appConfig.ui?.link?.variants?.active?.true, props.activeClass),
				false: mergeClasses(appConfig.ui?.link?.variants?.active?.false, props.inactiveClass)
			} } }, appConfig.ui?.link || {})
		}));
		const to = (0, vue_exports.computed)(() => {
			const path = props.to ?? props.href;
			if (!path) return path;
			if (typeof path !== "string") return path;
			if (props.external || hasProtocol(path, { acceptRelative: true })) return path;
			if (props.locale === false) return path;
			const localePath = nuxtApp.$localePath;
			if (!localePath) return path;
			const codes = nuxtApp.$i18n?.localeCodes?.value;
			if (codes?.length && new RegExp(`^/(${codes.join("|")})($|[/?#])`).test(path)) return path;
			return localePath(path, typeof props.locale === "string" ? props.locale : void 0) || path;
		});
		const isInternalLink = (0, vue_exports.computed)(() => {
			if (!to.value) return false;
			if (props.external) return false;
			if (typeof to.value !== "string") return true;
			if (hasProtocol(to.value, { acceptRelative: true })) return false;
			if (props.target && props.target !== "_self") return false;
			return true;
		});
		const rel = (0, vue_exports.computed)(() => {
			if (props.noRel) return null;
			if (props.rel !== void 0) return props.rel || null;
			if (!isInternalLink.value || props.target && props.target !== "_self") return "noopener noreferrer";
			return null;
		});
		function isLinkActive({ route: linkRoute, isActive, isExactActive } = {}) {
			if (props.active !== void 0) return props.active;
			if (!to.value) return false;
			if (props.exactQuery === "partial") {
				if (!isPartiallyEqual(linkRoute.query, route.query)) return false;
			} else if (props.exactQuery === true) {
				if (!isEqual(linkRoute.query, route.query)) return false;
			}
			if (props.exactHash && linkRoute.hash !== route.hash) return false;
			if (props.exact && isExactActive) return true;
			if (!props.exact && isActive) return true;
			return false;
		}
		function resolveLinkClass({ route: route2, isActive, isExactActive, prefetched } = {}) {
			const active = isLinkActive({
				route: route2,
				isActive,
				isExactActive
			});
			const prefetchedClass = prefetched ? props.prefetchedClass : void 0;
			if (props.raw) return [
				props.class,
				active ? props.activeClass : props.inactiveClass,
				prefetchedClass
			];
			return ui.value({
				class: prefetchedClass ? [props.class, prefetchedClass] : props.class,
				active,
				disabled: props.disabled
			});
		}
		(0, vue_exports.getCurrentInstance)();
		let prefetchApi;
		function onPrefetch() {
			prefetchApi?.prefetch?.(nuxtApp);
		}
		function onInteraction() {
			if (!prefetchApi?.prefetched) {
				if (prefetchApi?.shouldPrefetch?.("interaction")) onPrefetch();
				return;
			}
			if (prefetchApi.fullPath === void 0) return;
			const { pathname, search } = new URL(prefetchApi.fullPath, (void 0).location.href);
			nuxtApp._prefetch?.promote?.(pathname + search);
		}
		function getPrefetchListeners({ prefetch, shouldPrefetch, prefetched, isExternal }, attrs, linkRoute) {
			if (!prefetch || !shouldPrefetch) return;
			prefetchApi = {
				prefetch,
				shouldPrefetch,
				prefetched,
				fullPath: isExternal ? void 0 : linkRoute?.fullPath
			};
			if (!prefetched && !shouldPrefetch("interaction")) return;
			return (0, vue_exports.mergeProps)({
				onPointerenter: attrs.onPointerenter,
				onFocus: attrs.onFocus,
				onPointerdown: attrs.onPointerdown
			}, {
				onPointerenter: onInteraction,
				onFocus: onInteraction,
				onPointerdown: onInteraction
			});
		}
		return (_ctx, _push, _parent, _attrs) => {
			if (isInternalLink.value) _push(ssrRenderNuxtLink(NuxtLink, (0, vue_exports.mergeProps)((0, vue_exports.unref)(nuxtLinkProps), {
				to: to.value,
				custom: ""
			}, _attrs), {
				default: (0, vue_exports.withCtx)(({ href, navigate, route: linkRoute, isActive, isExactActive, ...rest }, _push, _parent, _scopeId) => {
					if (_push) {
						if (__props.custom) _push((0, server_renderer_exports.ssrRenderComponent)((0, vue_exports.unref)(Slot), null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) (0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "default", {
									..._ctx.$attrs,
									...__props.exact && isExactActive ? { "aria-current": props.ariaCurrentValue } : {},
									...rest.prefetched && __props.prefetchedClass ? { class: __props.prefetchedClass } : {},
									...getPrefetchListeners(rest, _ctx.$attrs, linkRoute),
									as: __props.as,
									type: __props.type,
									disabled: __props.disabled,
									href,
									navigate,
									rel: rel.value,
									target: rest.target,
									isExternal: rest.isExternal,
									active: isLinkActive({
										route: linkRoute,
										isActive,
										isExactActive
									})
								}, null, _push, _parent, _scopeId);
								else return [(0, vue_exports.renderSlot)(_ctx.$slots, "default", {
									..._ctx.$attrs,
									...__props.exact && isExactActive ? { "aria-current": props.ariaCurrentValue } : {},
									...rest.prefetched && __props.prefetchedClass ? { class: __props.prefetchedClass } : {},
									...getPrefetchListeners(rest, _ctx.$attrs, linkRoute),
									as: __props.as,
									type: __props.type,
									disabled: __props.disabled,
									href,
									navigate,
									rel: rel.value,
									target: rest.target,
									isExternal: rest.isExternal,
									active: isLinkActive({
										route: linkRoute,
										isActive,
										isExactActive
									})
								})];
							}),
							_: 2
						}, _parent, _scopeId));
						else _push((0, server_renderer_exports.ssrRenderComponent)(_sfc_main$4, (0, vue_exports.mergeProps)({
							..._ctx.$attrs,
							...__props.exact && isExactActive ? { "aria-current": props.ariaCurrentValue } : {},
							as: __props.as,
							type: __props.type,
							disabled: __props.disabled,
							href,
							navigate,
							rel: rel.value,
							target: rest.target,
							isExternal: rest.isExternal,
							...getPrefetchListeners(rest, _ctx.$attrs, linkRoute)
						}, { class: resolveLinkClass({
							route: linkRoute,
							isActive,
							isExactActive,
							prefetched: rest.prefetched
						}) }), {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) (0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "default", { active: isLinkActive({
									route: linkRoute,
									isActive,
									isExactActive
								}) }, null, _push, _parent, _scopeId);
								else return [(0, vue_exports.renderSlot)(_ctx.$slots, "default", { active: isLinkActive({
									route: linkRoute,
									isActive,
									isExactActive
								}) })];
							}),
							_: 2
						}, _parent, _scopeId));
					} else return [__props.custom ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)((0, vue_exports.unref)(Slot), { key: 0 }, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.renderSlot)(_ctx.$slots, "default", {
							..._ctx.$attrs,
							...__props.exact && isExactActive ? { "aria-current": props.ariaCurrentValue } : {},
							...rest.prefetched && __props.prefetchedClass ? { class: __props.prefetchedClass } : {},
							...getPrefetchListeners(rest, _ctx.$attrs, linkRoute),
							as: __props.as,
							type: __props.type,
							disabled: __props.disabled,
							href,
							navigate,
							rel: rel.value,
							target: rest.target,
							isExternal: rest.isExternal,
							active: isLinkActive({
								route: linkRoute,
								isActive,
								isExactActive
							})
						})]),
						_: 2
					}, 1024)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(_sfc_main$4, (0, vue_exports.mergeProps)({ key: 1 }, {
						..._ctx.$attrs,
						...__props.exact && isExactActive ? { "aria-current": props.ariaCurrentValue } : {},
						as: __props.as,
						type: __props.type,
						disabled: __props.disabled,
						href,
						navigate,
						rel: rel.value,
						target: rest.target,
						isExternal: rest.isExternal,
						...getPrefetchListeners(rest, _ctx.$attrs, linkRoute)
					}, { class: resolveLinkClass({
						route: linkRoute,
						isActive,
						isExactActive,
						prefetched: rest.prefetched
					}) }), {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.renderSlot)(_ctx.$slots, "default", { active: isLinkActive({
							route: linkRoute,
							isActive,
							isExactActive
						}) })]),
						_: 2
					}, 1040, ["class"]))];
				}),
				_: 3
			}, _parent));
			else if (__props.custom) _push((0, server_renderer_exports.ssrRenderComponent)((0, vue_exports.unref)(Slot), _attrs, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) (0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "default", {
						..._ctx.$attrs,
						as: __props.as,
						type: __props.type,
						disabled: __props.disabled,
						...to.value ? {
							href: String(to.value),
							target: props.target,
							rel: rel.value,
							isExternal: true
						} : {},
						active: __props.active ?? false
					}, null, _push, _parent, _scopeId);
					else return [(0, vue_exports.renderSlot)(_ctx.$slots, "default", {
						..._ctx.$attrs,
						as: __props.as,
						type: __props.type,
						disabled: __props.disabled,
						...to.value ? {
							href: String(to.value),
							target: props.target,
							rel: rel.value,
							isExternal: true
						} : {},
						active: __props.active ?? false
					})];
				}),
				_: 3
			}, _parent));
			else _push((0, server_renderer_exports.ssrRenderComponent)(_sfc_main$4, (0, vue_exports.mergeProps)({
				..._ctx.$attrs,
				as: __props.as,
				type: __props.type,
				disabled: __props.disabled,
				...to.value ? {
					href: String(to.value),
					target: props.target,
					rel: rel.value,
					isExternal: true
				} : {}
			}, { class: resolveLinkClass() }, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) (0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "default", { active: __props.active ?? false }, null, _push, _parent, _scopeId);
					else return [(0, vue_exports.renderSlot)(_ctx.$slots, "default", { active: __props.active ?? false })];
				}),
				_: 3
			}, _parent));
		};
	}
});
var _sfc_setup$3 = _sfc_main$3.setup;
_sfc_main$3.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("../../../node_modules/.pnpm/@nuxt+ui@4.13.1_0a2d12752ee42cec88d0a9178a620b40/node_modules/@nuxt/ui/dist/runtime/components/Link.vue");
	return _sfc_setup$3 ? _sfc_setup$3(props, ctx) : void 0;
};
// virtual:nuxt:%23build%2Fui%2Fbutton.ts
var virtual_nuxt__23build_2Fui_2Fbutton_default = {
	"slots": {
		"base": ["rounded-md font-medium inline-flex items-center disabled:cursor-not-allowed aria-disabled:cursor-not-allowed disabled:opacity-75 aria-disabled:opacity-75", "transition-colors"],
		"label": "truncate",
		"leadingIcon": "shrink-0",
		"leadingAvatar": "shrink-0",
		"leadingAvatarSize": "",
		"trailingIcon": "shrink-0"
	},
	"variants": {
		"fieldGroup": {
			"horizontal": "not-only:first:rounded-e-none not-only:last:rounded-s-none not-last:not-first:rounded-none focus-visible:z-[1]",
			"vertical": "not-only:first:rounded-b-none not-only:last:rounded-t-none not-last:not-first:rounded-none focus-visible:z-[1]"
		},
		"color": {
			"primary": "",
			"neutral": "",
			"warning": "",
			"error": "",
			"success": ""
		},
		"variant": {
			"solid": "",
			"outline": "",
			"soft": "",
			"subtle": "",
			"ghost": "",
			"link": ""
		},
		"size": {
			"xs": {
				"base": "px-2 py-1 text-xs gap-1",
				"leadingIcon": "size-4",
				"leadingAvatarSize": "3xs",
				"trailingIcon": "size-4"
			},
			"sm": {
				"base": "px-2.5 py-1.5 text-xs gap-1.5",
				"leadingIcon": "size-4",
				"leadingAvatarSize": "3xs",
				"trailingIcon": "size-4"
			},
			"md": {
				"base": "px-2.5 py-1.5 text-sm gap-1.5",
				"leadingIcon": "size-5",
				"leadingAvatarSize": "2xs",
				"trailingIcon": "size-5"
			},
			"lg": {
				"base": "px-3 py-2 text-sm gap-2",
				"leadingIcon": "size-5",
				"leadingAvatarSize": "2xs",
				"trailingIcon": "size-5"
			},
			"xl": {
				"base": "px-3 py-2 text-base gap-2",
				"leadingIcon": "size-6",
				"leadingAvatarSize": "xs",
				"trailingIcon": "size-6"
			}
		},
		"block": { "true": {
			"base": "w-full justify-center",
			"trailingIcon": "ms-auto"
		} },
		"square": { "true": "" },
		"leading": { "true": "" },
		"trailing": { "true": "" },
		"loading": { "true": "" },
		"active": {
			"true": { "base": "" },
			"false": { "base": "" }
		}
	},
	"compoundVariants": [
		{
			"color": "primary",
			"variant": "solid",
			"class": "text-inverted bg-primary hover:bg-primary/75 active:bg-primary/75 disabled:bg-primary aria-disabled:bg-primary outline-primary/25 focus-visible:outline-3"
		},
		{
			"color": "neutral",
			"variant": "solid",
			"class": "text-inverted bg-neutral hover:bg-neutral/75 active:bg-neutral/75 disabled:bg-neutral aria-disabled:bg-neutral outline-neutral/25 focus-visible:outline-3"
		},
		{
			"color": "warning",
			"variant": "solid",
			"class": "text-inverted bg-warning hover:bg-warning/75 active:bg-warning/75 disabled:bg-warning aria-disabled:bg-warning outline-warning/25 focus-visible:outline-3"
		},
		{
			"color": "error",
			"variant": "solid",
			"class": "text-inverted bg-error hover:bg-error/75 active:bg-error/75 disabled:bg-error aria-disabled:bg-error outline-error/25 focus-visible:outline-3"
		},
		{
			"color": "success",
			"variant": "solid",
			"class": "text-inverted bg-success hover:bg-success/75 active:bg-success/75 disabled:bg-success aria-disabled:bg-success outline-success/25 focus-visible:outline-3"
		},
		{
			"color": "primary",
			"variant": "outline",
			"class": "ring ring-inset ring-primary/50 text-primary hover:bg-primary/10 active:bg-primary/10 disabled:bg-transparent aria-disabled:bg-transparent dark:disabled:bg-transparent dark:aria-disabled:bg-transparent outline-primary/25 focus-visible:outline-3 focus-visible:ring-primary"
		},
		{
			"color": "neutral",
			"variant": "outline",
			"class": "ring ring-inset ring-neutral/50 text-neutral hover:bg-neutral/10 active:bg-neutral/10 disabled:bg-transparent aria-disabled:bg-transparent dark:disabled:bg-transparent dark:aria-disabled:bg-transparent outline-neutral/25 focus-visible:outline-3 focus-visible:ring-neutral"
		},
		{
			"color": "warning",
			"variant": "outline",
			"class": "ring ring-inset ring-warning/50 text-warning hover:bg-warning/10 active:bg-warning/10 disabled:bg-transparent aria-disabled:bg-transparent dark:disabled:bg-transparent dark:aria-disabled:bg-transparent outline-warning/25 focus-visible:outline-3 focus-visible:ring-warning"
		},
		{
			"color": "error",
			"variant": "outline",
			"class": "ring ring-inset ring-error/50 text-error hover:bg-error/10 active:bg-error/10 disabled:bg-transparent aria-disabled:bg-transparent dark:disabled:bg-transparent dark:aria-disabled:bg-transparent outline-error/25 focus-visible:outline-3 focus-visible:ring-error"
		},
		{
			"color": "success",
			"variant": "outline",
			"class": "ring ring-inset ring-success/50 text-success hover:bg-success/10 active:bg-success/10 disabled:bg-transparent aria-disabled:bg-transparent dark:disabled:bg-transparent dark:aria-disabled:bg-transparent outline-success/25 focus-visible:outline-3 focus-visible:ring-success"
		},
		{
			"color": "primary",
			"variant": "soft",
			"class": "text-primary bg-primary/10 hover:bg-primary/15 active:bg-primary/15 outline-primary/25 focus-visible:outline-3 disabled:bg-primary/10 aria-disabled:bg-primary/10"
		},
		{
			"color": "neutral",
			"variant": "soft",
			"class": "text-neutral bg-neutral/10 hover:bg-neutral/15 active:bg-neutral/15 outline-neutral/25 focus-visible:outline-3 disabled:bg-neutral/10 aria-disabled:bg-neutral/10"
		},
		{
			"color": "warning",
			"variant": "soft",
			"class": "text-warning bg-warning/10 hover:bg-warning/15 active:bg-warning/15 outline-warning/25 focus-visible:outline-3 disabled:bg-warning/10 aria-disabled:bg-warning/10"
		},
		{
			"color": "error",
			"variant": "soft",
			"class": "text-error bg-error/10 hover:bg-error/15 active:bg-error/15 outline-error/25 focus-visible:outline-3 disabled:bg-error/10 aria-disabled:bg-error/10"
		},
		{
			"color": "success",
			"variant": "soft",
			"class": "text-success bg-success/10 hover:bg-success/15 active:bg-success/15 outline-success/25 focus-visible:outline-3 disabled:bg-success/10 aria-disabled:bg-success/10"
		},
		{
			"color": "primary",
			"variant": "subtle",
			"class": "text-primary ring ring-inset ring-primary/25 bg-primary/10 hover:bg-primary/15 active:bg-primary/15 disabled:bg-primary/10 aria-disabled:bg-primary/10 outline-primary/25 focus-visible:outline-3 focus-visible:ring-primary"
		},
		{
			"color": "neutral",
			"variant": "subtle",
			"class": "text-neutral ring ring-inset ring-neutral/25 bg-neutral/10 hover:bg-neutral/15 active:bg-neutral/15 disabled:bg-neutral/10 aria-disabled:bg-neutral/10 outline-neutral/25 focus-visible:outline-3 focus-visible:ring-neutral"
		},
		{
			"color": "warning",
			"variant": "subtle",
			"class": "text-warning ring ring-inset ring-warning/25 bg-warning/10 hover:bg-warning/15 active:bg-warning/15 disabled:bg-warning/10 aria-disabled:bg-warning/10 outline-warning/25 focus-visible:outline-3 focus-visible:ring-warning"
		},
		{
			"color": "error",
			"variant": "subtle",
			"class": "text-error ring ring-inset ring-error/25 bg-error/10 hover:bg-error/15 active:bg-error/15 disabled:bg-error/10 aria-disabled:bg-error/10 outline-error/25 focus-visible:outline-3 focus-visible:ring-error"
		},
		{
			"color": "success",
			"variant": "subtle",
			"class": "text-success ring ring-inset ring-success/25 bg-success/10 hover:bg-success/15 active:bg-success/15 disabled:bg-success/10 aria-disabled:bg-success/10 outline-success/25 focus-visible:outline-3 focus-visible:ring-success"
		},
		{
			"color": "primary",
			"variant": "ghost",
			"class": "text-primary hover:bg-primary/10 active:bg-primary/10 outline-primary/25 focus-visible:outline-3 disabled:bg-transparent aria-disabled:bg-transparent dark:disabled:bg-transparent dark:aria-disabled:bg-transparent"
		},
		{
			"color": "neutral",
			"variant": "ghost",
			"class": "text-neutral hover:bg-neutral/10 active:bg-neutral/10 outline-neutral/25 focus-visible:outline-3 disabled:bg-transparent aria-disabled:bg-transparent dark:disabled:bg-transparent dark:aria-disabled:bg-transparent"
		},
		{
			"color": "warning",
			"variant": "ghost",
			"class": "text-warning hover:bg-warning/10 active:bg-warning/10 outline-warning/25 focus-visible:outline-3 disabled:bg-transparent aria-disabled:bg-transparent dark:disabled:bg-transparent dark:aria-disabled:bg-transparent"
		},
		{
			"color": "error",
			"variant": "ghost",
			"class": "text-error hover:bg-error/10 active:bg-error/10 outline-error/25 focus-visible:outline-3 disabled:bg-transparent aria-disabled:bg-transparent dark:disabled:bg-transparent dark:aria-disabled:bg-transparent"
		},
		{
			"color": "success",
			"variant": "ghost",
			"class": "text-success hover:bg-success/10 active:bg-success/10 outline-success/25 focus-visible:outline-3 disabled:bg-transparent aria-disabled:bg-transparent dark:disabled:bg-transparent dark:aria-disabled:bg-transparent"
		},
		{
			"color": "primary",
			"variant": "link",
			"class": "text-primary hover:text-primary/75 active:text-primary/75 disabled:text-primary aria-disabled:text-primary outline-primary/25 focus-visible:outline-3"
		},
		{
			"color": "neutral",
			"variant": "link",
			"class": "text-neutral hover:text-neutral/75 active:text-neutral/75 disabled:text-neutral aria-disabled:text-neutral outline-neutral/25 focus-visible:outline-3"
		},
		{
			"color": "warning",
			"variant": "link",
			"class": "text-warning hover:text-warning/75 active:text-warning/75 disabled:text-warning aria-disabled:text-warning outline-warning/25 focus-visible:outline-3"
		},
		{
			"color": "error",
			"variant": "link",
			"class": "text-error hover:text-error/75 active:text-error/75 disabled:text-error aria-disabled:text-error outline-error/25 focus-visible:outline-3"
		},
		{
			"color": "success",
			"variant": "link",
			"class": "text-success hover:text-success/75 active:text-success/75 disabled:text-success aria-disabled:text-success outline-success/25 focus-visible:outline-3"
		},
		{
			"color": "neutral",
			"variant": "solid",
			"class": "text-inverted bg-inverted hover:bg-inverted/90 active:bg-inverted/90 disabled:bg-inverted aria-disabled:bg-inverted outline-inverted/25 focus-visible:outline-3"
		},
		{
			"color": "neutral",
			"variant": "outline",
			"class": "ring ring-inset ring-accented text-default bg-default hover:bg-elevated active:bg-elevated disabled:bg-default aria-disabled:bg-default outline-inverted/25 focus-visible:outline-3 focus-visible:ring-inverted"
		},
		{
			"color": "neutral",
			"variant": "soft",
			"class": "text-default bg-elevated hover:bg-accented/75 active:bg-accented/75 outline-inverted/25 focus-visible:outline-3 disabled:bg-elevated aria-disabled:bg-elevated"
		},
		{
			"color": "neutral",
			"variant": "subtle",
			"class": "ring ring-inset ring-accented text-default bg-elevated hover:bg-accented/75 active:bg-accented/75 disabled:bg-elevated aria-disabled:bg-elevated outline-inverted/25 focus-visible:outline-3 focus-visible:ring-inverted"
		},
		{
			"color": "neutral",
			"variant": "ghost",
			"class": "text-default hover:bg-elevated active:bg-elevated outline-inverted/25 focus-visible:outline-3 hover:disabled:bg-transparent dark:hover:disabled:bg-transparent hover:aria-disabled:bg-transparent dark:hover:aria-disabled:bg-transparent"
		},
		{
			"color": "neutral",
			"variant": "link",
			"class": "text-muted hover:text-default active:text-default disabled:text-muted aria-disabled:text-muted outline-inverted/25 focus-visible:outline-3"
		},
		{
			"size": "xs",
			"square": true,
			"class": "p-1"
		},
		{
			"size": "sm",
			"square": true,
			"class": "p-1.5"
		},
		{
			"size": "md",
			"square": true,
			"class": "p-1.5"
		},
		{
			"size": "lg",
			"square": true,
			"class": "p-2"
		},
		{
			"size": "xl",
			"square": true,
			"class": "p-2"
		},
		{
			"loading": true,
			"leading": true,
			"class": { "leadingIcon": "animate-spin" }
		},
		{
			"loading": true,
			"leading": false,
			"trailing": true,
			"class": { "trailingIcon": "animate-spin" }
		}
	],
	"defaultVariants": {
		"color": "primary",
		"variant": "solid",
		"size": "md"
	}
};
// ../../node_modules/.pnpm/@nuxt+ui@4.13.1_0a2d12752ee42cec88d0a9178a620b40/node_modules/@nuxt/ui/dist/runtime/components/Button.vue
var _sfc_main$2 = {
	__name: "UButton",
	__ssrInlineRender: true,
	props: {
		label: {
			type: String,
			required: false
		},
		color: {
			type: null,
			required: false
		},
		activeColor: {
			type: null,
			required: false
		},
		variant: {
			type: null,
			required: false
		},
		activeVariant: {
			type: null,
			required: false
		},
		size: {
			type: null,
			required: false
		},
		square: {
			type: Boolean,
			required: false
		},
		block: {
			type: Boolean,
			required: false
		},
		loadingAuto: {
			type: Boolean,
			required: false
		},
		onClick: {
			type: [Function, Array],
			required: false
		},
		class: {
			type: null,
			required: false
		},
		ui: {
			type: Object,
			required: false
		},
		icon: {
			type: null,
			required: false
		},
		avatar: {
			type: Object,
			required: false
		},
		leading: {
			type: Boolean,
			required: false
		},
		leadingIcon: {
			type: null,
			required: false
		},
		trailing: {
			type: Boolean,
			required: false
		},
		trailingIcon: {
			type: null,
			required: false
		},
		loading: {
			type: Boolean,
			required: false
		},
		loadingIcon: {
			type: null,
			required: false
		},
		as: {
			type: null,
			required: false
		},
		type: {
			type: null,
			required: false
		},
		disabled: {
			type: Boolean,
			required: false
		},
		active: {
			type: Boolean,
			required: false
		},
		exact: {
			type: Boolean,
			required: false
		},
		exactQuery: {
			type: [Boolean, String],
			required: false
		},
		exactHash: {
			type: Boolean,
			required: false
		},
		inactiveClass: {
			type: String,
			required: false
		},
		locale: {
			type: [Boolean, String],
			required: false
		},
		to: {
			type: null,
			required: false
		},
		href: {
			type: null,
			required: false
		},
		external: {
			type: Boolean,
			required: false
		},
		target: {
			type: [
				String,
				Object,
				null
			],
			required: false
		},
		rel: {
			type: [
				String,
				Object,
				null
			],
			required: false
		},
		noRel: {
			type: Boolean,
			required: false
		},
		prefetchedClass: {
			type: String,
			required: false
		},
		prefetch: {
			type: Boolean,
			required: false
		},
		prefetchOn: {
			type: [String, Object],
			required: false
		},
		noPrefetch: {
			type: Boolean,
			required: false
		},
		trailingSlash: {
			type: String,
			required: false
		},
		activeClass: {
			type: String,
			required: false
		},
		exactActiveClass: {
			type: String,
			required: false
		},
		ariaCurrentValue: {
			type: String,
			required: false
		},
		viewTransition: {
			type: Boolean,
			required: false
		},
		replace: {
			type: Boolean,
			required: false
		}
	},
	setup(__props) {
		const _props = __props;
		const slots = (0, vue_exports.useSlots)();
		const props = useComponentProps("button", _props);
		const appConfig = useAppConfig();
		const { orientation, size: buttonSize } = useFieldGroup(_props);
		const isLink = (0, vue_exports.computed)(() => !!(props.to ?? props.href));
		const forwardedLinkProps = (0, vue_exports.computed)(() => {
			const forwarded = {};
			for (const key of linkKeys) {
				if (key === "type" || key === "disabled" || key === "onClick") continue;
				const value = props[key];
				if (value !== void 0) forwarded[key] = value;
			}
			return forwarded;
		});
		const loadingAutoState = (0, vue_exports.ref)(false);
		const formLoading = (0, vue_exports.inject)(formLoadingInjectionKey, void 0);
		async function onClickWrapper(event) {
			loadingAutoState.value = true;
			const callbacks = Array.isArray(props.onClick) ? props.onClick : [props.onClick];
			try {
				await Promise.all(callbacks.map((fn) => fn?.(event)));
			} finally {
				loadingAutoState.value = false;
			}
		}
		const isLoading = (0, vue_exports.computed)(() => {
			return props.loading || props.loadingAuto && (loadingAutoState.value || formLoading?.value && props.type === "submit");
		});
		const { isLeading, isTrailing, leadingIconName, trailingIconName } = useComponentIcons((0, vue_exports.computed)(() => ({
			icon: props.icon,
			leading: props.leading,
			leadingIcon: props.leadingIcon,
			trailing: props.trailing,
			trailingIcon: props.trailingIcon,
			loading: isLoading.value,
			loadingIcon: props.loadingIcon
		})));
		const ui = (0, vue_exports.computed)(() => tv({
			extend: virtual_nuxt__23build_2Fui_2Fbutton_default,
			...defu({ variants: { active: {
				true: { base: mergeClasses(appConfig.ui?.button?.variants?.active?.true?.base, props.activeClass) },
				false: { base: mergeClasses(appConfig.ui?.button?.variants?.active?.false?.base, props.inactiveClass) }
			} } }, appConfig.ui?.button || {})
		})({
			color: props.color,
			variant: props.variant,
			size: buttonSize.value ?? props.size,
			loading: isLoading.value,
			block: props.block,
			square: props.square || !slots.default && !props.label,
			leading: isLeading.value,
			trailing: isTrailing.value,
			fieldGroup: orientation.value
		}));
		return (_ctx, _push, _parent, _attrs) => {
			(0, server_renderer_exports.ssrRenderVNode)(_push, (0, vue_exports.createVNode)((0, vue_exports.resolveDynamicComponent)(isLink.value ? _sfc_main$3 : (0, vue_exports.unref)(LinkSlot)), (0, vue_exports.mergeProps)({
				type: (0, vue_exports.unref)(props).type,
				disabled: (0, vue_exports.unref)(props).disabled || isLoading.value
			}, isLink.value ? forwardedLinkProps.value : {
				as: (0, vue_exports.unref)(props).as,
				active: (0, vue_exports.unref)(props).active
			}, { custom: "" }, _attrs), {
				default: (0, vue_exports.withCtx)(({ active, ...slotProps }, _push, _parent, _scopeId) => {
					if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(_sfc_main$4, (0, vue_exports.mergeProps)({ "data-slot": "base" }, slotProps, {
						class: ui.value.base({
							class: [(0, vue_exports.unref)(props).ui?.base, (0, vue_exports.unref)(props).class],
							active,
							...active && (0, vue_exports.unref)(props).activeVariant ? { variant: (0, vue_exports.unref)(props).activeVariant } : {},
							...active && (0, vue_exports.unref)(props).activeColor ? { color: (0, vue_exports.unref)(props).activeColor } : {}
						}),
						onClick: onClickWrapper
					}), {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) {
								(0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "leading", { ui: ui.value }, () => {
									if ((0, vue_exports.unref)(isLeading) && (0, vue_exports.unref)(leadingIconName)) _push((0, server_renderer_exports.ssrRenderComponent)(_sfc_main$7, {
										name: (0, vue_exports.unref)(leadingIconName),
										"data-slot": "leadingIcon",
										class: ui.value.leadingIcon({
											class: (0, vue_exports.unref)(props).ui?.leadingIcon,
											active
										})
									}, null, _parent, _scopeId));
									else if (!!(0, vue_exports.unref)(props).avatar) _push((0, server_renderer_exports.ssrRenderComponent)(_sfc_main$5, (0, vue_exports.mergeProps)({ size: (0, vue_exports.unref)(props).ui?.leadingAvatarSize || ui.value.leadingAvatarSize() }, (0, vue_exports.unref)(props).avatar, {
										"data-slot": "leadingAvatar",
										class: ui.value.leadingAvatar({
											class: (0, vue_exports.unref)(props).ui?.leadingAvatar,
											active
										})
									}), null, _parent, _scopeId));
									else _push(`<!---->`);
								}, _push, _parent, _scopeId);
								(0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "default", { ui: ui.value }, () => {
									if ((0, vue_exports.unref)(props).label !== void 0 && (0, vue_exports.unref)(props).label !== null) _push(`<span data-slot="label" class="${(0, server_renderer_exports.ssrRenderClass)(ui.value.label({
										class: (0, vue_exports.unref)(props).ui?.label,
										active
									}))}"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(props).label)}</span>`);
									else _push(`<!---->`);
								}, _push, _parent, _scopeId);
								(0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "trailing", { ui: ui.value }, () => {
									if ((0, vue_exports.unref)(isTrailing) && (0, vue_exports.unref)(trailingIconName)) _push((0, server_renderer_exports.ssrRenderComponent)(_sfc_main$7, {
										name: (0, vue_exports.unref)(trailingIconName),
										"data-slot": "trailingIcon",
										class: ui.value.trailingIcon({
											class: (0, vue_exports.unref)(props).ui?.trailingIcon,
											active
										})
									}, null, _parent, _scopeId));
									else _push(`<!---->`);
								}, _push, _parent, _scopeId);
							} else return [
								(0, vue_exports.renderSlot)(_ctx.$slots, "leading", { ui: ui.value }, () => [(0, vue_exports.unref)(isLeading) && (0, vue_exports.unref)(leadingIconName) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(_sfc_main$7, {
									key: 0,
									name: (0, vue_exports.unref)(leadingIconName),
									"data-slot": "leadingIcon",
									class: ui.value.leadingIcon({
										class: (0, vue_exports.unref)(props).ui?.leadingIcon,
										active
									})
								}, null, 8, ["name", "class"])) : !!(0, vue_exports.unref)(props).avatar ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(_sfc_main$5, (0, vue_exports.mergeProps)({
									key: 1,
									size: (0, vue_exports.unref)(props).ui?.leadingAvatarSize || ui.value.leadingAvatarSize()
								}, (0, vue_exports.unref)(props).avatar, {
									"data-slot": "leadingAvatar",
									class: ui.value.leadingAvatar({
										class: (0, vue_exports.unref)(props).ui?.leadingAvatar,
										active
									})
								}), null, 16, ["size", "class"])) : (0, vue_exports.createCommentVNode)("", true)]),
								(0, vue_exports.renderSlot)(_ctx.$slots, "default", { ui: ui.value }, () => [(0, vue_exports.unref)(props).label !== void 0 && (0, vue_exports.unref)(props).label !== null ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
									key: 0,
									"data-slot": "label",
									class: ui.value.label({
										class: (0, vue_exports.unref)(props).ui?.label,
										active
									})
								}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(props).label), 3)) : (0, vue_exports.createCommentVNode)("", true)]),
								(0, vue_exports.renderSlot)(_ctx.$slots, "trailing", { ui: ui.value }, () => [(0, vue_exports.unref)(isTrailing) && (0, vue_exports.unref)(trailingIconName) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(_sfc_main$7, {
									key: 0,
									name: (0, vue_exports.unref)(trailingIconName),
									"data-slot": "trailingIcon",
									class: ui.value.trailingIcon({
										class: (0, vue_exports.unref)(props).ui?.trailingIcon,
										active
									})
								}, null, 8, ["name", "class"])) : (0, vue_exports.createCommentVNode)("", true)])
							];
						}),
						_: 2
					}, _parent, _scopeId));
					else return [(0, vue_exports.createVNode)(_sfc_main$4, (0, vue_exports.mergeProps)({ "data-slot": "base" }, slotProps, {
						class: ui.value.base({
							class: [(0, vue_exports.unref)(props).ui?.base, (0, vue_exports.unref)(props).class],
							active,
							...active && (0, vue_exports.unref)(props).activeVariant ? { variant: (0, vue_exports.unref)(props).activeVariant } : {},
							...active && (0, vue_exports.unref)(props).activeColor ? { color: (0, vue_exports.unref)(props).activeColor } : {}
						}),
						onClick: onClickWrapper
					}), {
						default: (0, vue_exports.withCtx)(() => [
							(0, vue_exports.renderSlot)(_ctx.$slots, "leading", { ui: ui.value }, () => [(0, vue_exports.unref)(isLeading) && (0, vue_exports.unref)(leadingIconName) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(_sfc_main$7, {
								key: 0,
								name: (0, vue_exports.unref)(leadingIconName),
								"data-slot": "leadingIcon",
								class: ui.value.leadingIcon({
									class: (0, vue_exports.unref)(props).ui?.leadingIcon,
									active
								})
							}, null, 8, ["name", "class"])) : !!(0, vue_exports.unref)(props).avatar ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(_sfc_main$5, (0, vue_exports.mergeProps)({
								key: 1,
								size: (0, vue_exports.unref)(props).ui?.leadingAvatarSize || ui.value.leadingAvatarSize()
							}, (0, vue_exports.unref)(props).avatar, {
								"data-slot": "leadingAvatar",
								class: ui.value.leadingAvatar({
									class: (0, vue_exports.unref)(props).ui?.leadingAvatar,
									active
								})
							}), null, 16, ["size", "class"])) : (0, vue_exports.createCommentVNode)("", true)]),
							(0, vue_exports.renderSlot)(_ctx.$slots, "default", { ui: ui.value }, () => [(0, vue_exports.unref)(props).label !== void 0 && (0, vue_exports.unref)(props).label !== null ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
								key: 0,
								"data-slot": "label",
								class: ui.value.label({
									class: (0, vue_exports.unref)(props).ui?.label,
									active
								})
							}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(props).label), 3)) : (0, vue_exports.createCommentVNode)("", true)]),
							(0, vue_exports.renderSlot)(_ctx.$slots, "trailing", { ui: ui.value }, () => [(0, vue_exports.unref)(isTrailing) && (0, vue_exports.unref)(trailingIconName) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(_sfc_main$7, {
								key: 0,
								name: (0, vue_exports.unref)(trailingIconName),
								"data-slot": "trailingIcon",
								class: ui.value.trailingIcon({
									class: (0, vue_exports.unref)(props).ui?.trailingIcon,
									active
								})
							}, null, 8, ["name", "class"])) : (0, vue_exports.createCommentVNode)("", true)])
						]),
						_: 2
					}, 1040, ["class"])];
				}),
				_: 3
			}), _parent);
		};
	}
};
var _sfc_setup$2 = _sfc_main$2.setup;
_sfc_main$2.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("../../../node_modules/.pnpm/@nuxt+ui@4.13.1_0a2d12752ee42cec88d0a9178a620b40/node_modules/@nuxt/ui/dist/runtime/components/Button.vue");
	return _sfc_setup$2 ? _sfc_setup$2(props, ctx) : void 0;
};
// virtual:nuxt:%23build%2Fui%2Fprogress.ts
var virtual_nuxt__23build_2Fui_2Fprogress_default = {
	"slots": {
		"root": "gap-2",
		"base": "relative overflow-hidden rounded-full bg-accented",
		"indicator": "rounded-full size-full transition-transform duration-200 ease-out motion-reduce:transition-none motion-reduce:data-[state=indeterminate]:animate-pulse",
		"status": "flex text-dimmed duration-200 ease-out motion-reduce:transition-none",
		"steps": "grid items-end",
		"step": "truncate text-end row-start-1 col-start-1 transition-opacity ease-out"
	},
	"variants": {
		"animation": {
			"carousel": "",
			"carousel-inverse": "",
			"swing": "",
			"elastic": ""
		},
		"color": {
			"primary": {
				"indicator": "bg-primary",
				"steps": "text-primary"
			},
			"neutral": {
				"indicator": "bg-inverted",
				"steps": "text-highlighted"
			},
			"warning": {
				"indicator": "bg-warning",
				"steps": "text-warning"
			},
			"error": {
				"indicator": "bg-error",
				"steps": "text-error"
			},
			"success": {
				"indicator": "bg-success",
				"steps": "text-success"
			}
		},
		"size": {
			"2xs": {
				"status": "text-xs",
				"steps": "text-xs"
			},
			"xs": {
				"status": "text-xs",
				"steps": "text-xs"
			},
			"sm": {
				"status": "text-sm",
				"steps": "text-sm"
			},
			"md": {
				"status": "text-sm",
				"steps": "text-sm"
			},
			"lg": {
				"status": "text-sm",
				"steps": "text-sm"
			},
			"xl": {
				"status": "text-base",
				"steps": "text-base"
			},
			"2xl": {
				"status": "text-base",
				"steps": "text-base"
			}
		},
		"step": {
			"active": { "step": "opacity-100" },
			"first": { "step": "opacity-100 text-muted" },
			"other": { "step": "opacity-0" },
			"last": { "step": "" }
		},
		"orientation": {
			"horizontal": {
				"root": "w-full flex flex-col",
				"base": "w-full",
				"status": "flex-row items-center justify-end w-(--percent) min-w-fit transition-[width]"
			},
			"vertical": {
				"root": "h-full flex flex-row-reverse",
				"base": "h-full",
				"status": "flex-col justify-end h-(--percent) min-h-fit transition-[height]"
			}
		},
		"inverted": { "true": { "status": "self-end" } }
	},
	"compoundVariants": [
		{
			"inverted": true,
			"orientation": "horizontal",
			"class": {
				"step": "text-start",
				"status": "flex-row-reverse"
			}
		},
		{
			"inverted": true,
			"orientation": "vertical",
			"class": {
				"steps": "items-start",
				"status": "flex-col-reverse"
			}
		},
		{
			"orientation": "horizontal",
			"size": "2xs",
			"class": "h-px"
		},
		{
			"orientation": "horizontal",
			"size": "xs",
			"class": "h-0.5"
		},
		{
			"orientation": "horizontal",
			"size": "sm",
			"class": "h-1"
		},
		{
			"orientation": "horizontal",
			"size": "md",
			"class": "h-2"
		},
		{
			"orientation": "horizontal",
			"size": "lg",
			"class": "h-3"
		},
		{
			"orientation": "horizontal",
			"size": "xl",
			"class": "h-4"
		},
		{
			"orientation": "horizontal",
			"size": "2xl",
			"class": "h-5"
		},
		{
			"orientation": "vertical",
			"size": "2xs",
			"class": "w-px"
		},
		{
			"orientation": "vertical",
			"size": "xs",
			"class": "w-0.5"
		},
		{
			"orientation": "vertical",
			"size": "sm",
			"class": "w-1"
		},
		{
			"orientation": "vertical",
			"size": "md",
			"class": "w-2"
		},
		{
			"orientation": "vertical",
			"size": "lg",
			"class": "w-3"
		},
		{
			"orientation": "vertical",
			"size": "xl",
			"class": "w-4"
		},
		{
			"orientation": "vertical",
			"size": "2xl",
			"class": "w-5"
		},
		{
			"orientation": "horizontal",
			"animation": "carousel",
			"class": { "indicator": "motion-safe:data-[state=indeterminate]:animate-[carousel_2s_linear_infinite] motion-safe:data-[state=indeterminate]:rtl:animate-[carousel-rtl_2s_linear_infinite]" }
		},
		{
			"orientation": "vertical",
			"animation": "carousel",
			"class": { "indicator": "motion-safe:data-[state=indeterminate]:animate-[carousel-vertical_2s_linear_infinite]" }
		},
		{
			"orientation": "horizontal",
			"animation": "carousel-inverse",
			"class": { "indicator": "motion-safe:data-[state=indeterminate]:animate-[carousel-inverse_2s_linear_infinite] motion-safe:data-[state=indeterminate]:rtl:animate-[carousel-inverse-rtl_2s_linear_infinite]" }
		},
		{
			"orientation": "vertical",
			"animation": "carousel-inverse",
			"class": { "indicator": "motion-safe:data-[state=indeterminate]:animate-[carousel-inverse-vertical_2s_linear_infinite]" }
		},
		{
			"orientation": "horizontal",
			"animation": "swing",
			"class": { "indicator": "motion-safe:data-[state=indeterminate]:animate-[swing_2s_var(--ease-in-out)_infinite]" }
		},
		{
			"orientation": "vertical",
			"animation": "swing",
			"class": { "indicator": "motion-safe:data-[state=indeterminate]:animate-[swing-vertical_2s_var(--ease-in-out)_infinite]" }
		},
		{
			"orientation": "horizontal",
			"animation": "elastic",
			"class": { "indicator": "relative motion-safe:data-[state=indeterminate]:animate-[elastic_2s_var(--ease-in-out)_infinite]" }
		},
		{
			"orientation": "vertical",
			"animation": "elastic",
			"class": { "indicator": "relative motion-safe:data-[state=indeterminate]:animate-[elastic-vertical_2s_var(--ease-in-out)_infinite]" }
		}
	],
	"defaultVariants": {
		"animation": "carousel",
		"color": "primary",
		"size": "md"
	}
};
// ../../node_modules/.pnpm/@nuxt+ui@4.13.1_0a2d12752ee42cec88d0a9178a620b40/node_modules/@nuxt/ui/dist/runtime/components/Progress.vue
var _sfc_main$1 = {
	__name: "UProgress",
	__ssrInlineRender: true,
	props: {
		as: {
			type: null,
			required: false
		},
		max: {
			type: [Number, Array],
			required: false
		},
		status: {
			type: Boolean,
			required: false
		},
		inverted: {
			type: Boolean,
			required: false,
			default: false
		},
		size: {
			type: null,
			required: false
		},
		color: {
			type: null,
			required: false
		},
		orientation: {
			type: null,
			required: false,
			default: "horizontal"
		},
		animation: {
			type: null,
			required: false
		},
		class: {
			type: null,
			required: false
		},
		ui: {
			type: Object,
			required: false
		},
		getValueLabel: {
			type: Function,
			required: false
		},
		getValueText: {
			type: Function,
			required: false
		},
		modelValue: {
			type: [Number, null],
			required: false,
			default: null
		}
	},
	emits: ["update:modelValue", "update:max"],
	setup(__props, { emit: __emit }) {
		const _props = __props;
		const emits = __emit;
		const slots = (0, vue_exports.useSlots)();
		const props = useComponentProps("progress", _props);
		const { dir } = useLocale();
		const appConfig = useAppConfig();
		const rootProps = useForwardProps(props, [
			"getValueLabel",
			"getValueText",
			"modelValue"
		], emits);
		const isIndeterminate = (0, vue_exports.computed)(() => rootProps.value.modelValue === null);
		const hasSteps = (0, vue_exports.computed)(() => Array.isArray(props.max));
		const realMax = (0, vue_exports.computed)(() => {
			if (isIndeterminate.value || !props.max) return;
			if (Array.isArray(props.max)) return props.max.length - 1;
			return Number(props.max);
		});
		const percent = (0, vue_exports.computed)(() => {
			if (isIndeterminate.value) return;
			switch (true) {
				case rootProps.value.modelValue < 0: return 0;
				case rootProps.value.modelValue > (realMax.value ?? 100): return 100;
				default: return Math.round(rootProps.value.modelValue / (realMax.value ?? 100) * 100);
			}
		});
		const indicatorStyle = (0, vue_exports.computed)(() => {
			if (percent.value === void 0) return;
			if (props.orientation === "vertical") return { transform: `translateY(${props.inverted ? "" : "-"}${100 - percent.value}%)` };
			else if (dir.value === "rtl") return { transform: `translateX(${props.inverted ? "-" : ""}${100 - percent.value}%)` };
			else return { transform: `translateX(${props.inverted ? "" : "-"}${100 - percent.value}%)` };
		});
		const statusStyle = (0, vue_exports.computed)(() => ({ "--percent": `${Math.max(percent.value ?? 0, 0)}%` }));
		function isActive(index) {
			return index === Number(props.modelValue);
		}
		function isFirst(index) {
			return index === 0;
		}
		function isLast(index) {
			return index === realMax.value;
		}
		function stepVariant(index) {
			index = Number(index);
			if (isActive(index) && !isFirst(index)) return "active";
			if (isFirst(index) && isActive(index)) return "first";
			if (isLast(index) && isActive(index)) return "last";
			return "other";
		}
		const ui = (0, vue_exports.computed)(() => tv({
			extend: virtual_nuxt__23build_2Fui_2Fprogress_default,
			...appConfig.ui?.progress || {}
		})({
			animation: props.animation,
			size: props.size,
			color: props.color,
			orientation: props.orientation,
			inverted: props.inverted
		}));
		const themeColors = (0, vue_exports.computed)(() => Object.keys({
			...virtual_nuxt__23build_2Fui_2Fprogress_default.variants?.color,
			...appConfig.ui?.progress?.variants?.color
		}));
		const customColor = (0, vue_exports.computed)(() => props.color && !themeColors.value.includes(props.color) ? props.color : void 0);
		return (_ctx, _push, _parent, _attrs) => {
			_push((0, server_renderer_exports.ssrRenderComponent)((0, vue_exports.unref)(Primitive), (0, vue_exports.mergeProps)({
				as: (0, vue_exports.unref)(props).as,
				"data-orientation": (0, vue_exports.unref)(props).orientation,
				"data-slot": "root",
				class: ui.value.root({ class: [(0, vue_exports.unref)(props).ui?.root, (0, vue_exports.unref)(props).class] })
			}, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						if (!isIndeterminate.value && ((0, vue_exports.unref)(props).status || !!slots.status)) {
							_push(`<div data-slot="status" class="${(0, server_renderer_exports.ssrRenderClass)(ui.value.status({ class: (0, vue_exports.unref)(props).ui?.status }))}" style="${(0, server_renderer_exports.ssrRenderStyle)(statusStyle.value)}"${_scopeId}>`);
							(0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "status", { percent: percent.value }, () => {
								_push(`${(0, server_renderer_exports.ssrInterpolate)(percent.value)}% `);
							}, _push, _parent, _scopeId);
							_push(`</div>`);
						} else _push(`<!---->`);
						_push((0, server_renderer_exports.ssrRenderComponent)((0, vue_exports.unref)(ProgressRoot_default), (0, vue_exports.mergeProps)((0, vue_exports.unref)(rootProps), {
							max: realMax.value,
							"data-slot": "base",
							class: ui.value.base({ class: (0, vue_exports.unref)(props).ui?.base }),
							style: { "transform": "translateZ(0)" }
						}), {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push((0, server_renderer_exports.ssrRenderComponent)((0, vue_exports.unref)(ProgressIndicator_default), {
									"data-slot": "indicator",
									class: ui.value.indicator({ class: (0, vue_exports.unref)(props).ui?.indicator }),
									style: [indicatorStyle.value, customColor.value ? { backgroundColor: customColor.value } : void 0]
								}, null, _parent, _scopeId));
								else return [(0, vue_exports.createVNode)((0, vue_exports.unref)(ProgressIndicator_default), {
									"data-slot": "indicator",
									class: ui.value.indicator({ class: (0, vue_exports.unref)(props).ui?.indicator }),
									style: [indicatorStyle.value, customColor.value ? { backgroundColor: customColor.value } : void 0]
								}, null, 8, ["class", "style"])];
							}),
							_: 1
						}, _parent, _scopeId));
						if (hasSteps.value) {
							_push(`<div data-slot="steps" class="${(0, server_renderer_exports.ssrRenderClass)(ui.value.steps({ class: (0, vue_exports.unref)(props).ui?.steps }))}" style="${(0, server_renderer_exports.ssrRenderStyle)(customColor.value ? { color: customColor.value } : void 0)}"${_scopeId}><!--[-->`);
							ssrRenderList((0, vue_exports.unref)(props).max, (step, index) => {
								_push(`<div data-slot="step" class="${(0, server_renderer_exports.ssrRenderClass)(ui.value.step({
									class: (0, vue_exports.unref)(props).ui?.step,
									step: stepVariant(index)
								}))}"${_scopeId}>`);
								(0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, `step-${index}`, { step }, () => {
									_push(`${(0, server_renderer_exports.ssrInterpolate)(step)}`);
								}, _push, _parent, _scopeId);
								_push(`</div>`);
							});
							_push(`<!--]--></div>`);
						} else _push(`<!---->`);
					} else return [
						!isIndeterminate.value && ((0, vue_exports.unref)(props).status || !!slots.status) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
							key: 0,
							"data-slot": "status",
							class: ui.value.status({ class: (0, vue_exports.unref)(props).ui?.status }),
							style: statusStyle.value
						}, [(0, vue_exports.renderSlot)(_ctx.$slots, "status", { percent: percent.value }, () => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(percent.value) + "% ", 1)])], 6)) : (0, vue_exports.createCommentVNode)("", true),
						(0, vue_exports.createVNode)((0, vue_exports.unref)(ProgressRoot_default), (0, vue_exports.mergeProps)((0, vue_exports.unref)(rootProps), {
							max: realMax.value,
							"data-slot": "base",
							class: ui.value.base({ class: (0, vue_exports.unref)(props).ui?.base }),
							style: { "transform": "translateZ(0)" }
						}), {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)((0, vue_exports.unref)(ProgressIndicator_default), {
								"data-slot": "indicator",
								class: ui.value.indicator({ class: (0, vue_exports.unref)(props).ui?.indicator }),
								style: [indicatorStyle.value, customColor.value ? { backgroundColor: customColor.value } : void 0]
							}, null, 8, ["class", "style"])]),
							_: 1
						}, 16, ["max", "class"]),
						hasSteps.value ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
							key: 1,
							"data-slot": "steps",
							class: ui.value.steps({ class: (0, vue_exports.unref)(props).ui?.steps }),
							style: customColor.value ? { color: customColor.value } : void 0
						}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(props).max, (step, index) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
								key: index,
								"data-slot": "step",
								class: ui.value.step({
									class: (0, vue_exports.unref)(props).ui?.step,
									step: stepVariant(index)
								})
							}, [(0, vue_exports.renderSlot)(_ctx.$slots, `step-${index}`, { step }, () => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(step), 1)])], 2);
						}), 128))], 6)) : (0, vue_exports.createCommentVNode)("", true)
					];
				}),
				_: 3
			}, _parent));
		};
	}
};
var _sfc_setup$1 = _sfc_main$1.setup;
_sfc_main$1.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("../../../node_modules/.pnpm/@nuxt+ui@4.13.1_0a2d12752ee42cec88d0a9178a620b40/node_modules/@nuxt/ui/dist/runtime/components/Progress.vue");
	return _sfc_setup$1 ? _sfc_setup$1(props, ctx) : void 0;
};
// virtual:nuxt:%23build%2Fui%2Ftoast.ts
var virtual_nuxt__23build_2Fui_2Ftoast_default = {
	"slots": {
		"root": "relative group overflow-hidden bg-default shadow-lg rounded-lg ring ring-default p-4 flex gap-2.5",
		"wrapper": "w-0 flex-1 flex flex-col",
		"title": "text-sm font-medium text-highlighted",
		"description": "text-sm text-muted",
		"icon": "shrink-0 size-5",
		"avatar": "shrink-0",
		"avatarSize": "2xl",
		"actions": "flex gap-1.5 shrink-0",
		"progress": "absolute inset-x-0 bottom-0",
		"close": "p-0"
	},
	"variants": {
		"color": {
			"primary": {
				"root": "outline-primary/25 focus-visible:outline-3 focus-visible:ring-primary",
				"icon": "text-primary"
			},
			"neutral": {
				"root": "outline-inverted/25 focus-visible:outline-3 focus-visible:ring-inverted",
				"icon": "text-highlighted"
			},
			"warning": {
				"root": "outline-warning/25 focus-visible:outline-3 focus-visible:ring-warning",
				"icon": "text-warning"
			},
			"error": {
				"root": "outline-error/25 focus-visible:outline-3 focus-visible:ring-error",
				"icon": "text-error"
			},
			"success": {
				"root": "outline-success/25 focus-visible:outline-3 focus-visible:ring-success",
				"icon": "text-success"
			}
		},
		"orientation": {
			"horizontal": {
				"root": "items-center",
				"actions": "items-center"
			},
			"vertical": {
				"root": "items-start",
				"actions": "items-start mt-2.5"
			}
		},
		"title": { "true": { "description": "mt-1" } }
	},
	"defaultVariants": { "color": "primary" }
};
// ../../node_modules/.pnpm/@nuxt+ui@4.13.1_0a2d12752ee42cec88d0a9178a620b40/node_modules/@nuxt/ui/dist/runtime/components/Toast.vue
var _sfc_main = {
	__name: "UToast",
	__ssrInlineRender: true,
	props: {
		as: {
			type: null,
			required: false
		},
		title: {
			type: [
				String,
				Object,
				Function
			],
			required: false
		},
		description: {
			type: [
				String,
				Object,
				Function
			],
			required: false
		},
		icon: {
			type: null,
			required: false
		},
		avatar: {
			type: Object,
			required: false
		},
		color: {
			type: null,
			required: false
		},
		orientation: {
			type: null,
			required: false,
			default: "vertical"
		},
		close: {
			type: [Boolean, Object],
			required: false,
			default: true
		},
		closeIcon: {
			type: null,
			required: false
		},
		actions: {
			type: Array,
			required: false
		},
		duration: {
			type: Number,
			required: false
		},
		progress: {
			type: [Boolean, Object],
			required: false,
			default: true
		},
		class: {
			type: null,
			required: false
		},
		ui: {
			type: Object,
			required: false
		},
		defaultOpen: {
			type: Boolean,
			required: false
		},
		open: {
			type: Boolean,
			required: false
		},
		type: {
			type: String,
			required: false
		}
	},
	emits: [
		"escapeKeyDown",
		"pause",
		"resume",
		"swipeStart",
		"swipeMove",
		"swipeCancel",
		"swipeEnd",
		"update:open"
	],
	setup(__props, { expose: __expose, emit: __emit }) {
		const _props = __props;
		const emits = __emit;
		const slots = (0, vue_exports.useSlots)();
		const props = useComponentProps("toast", _props);
		const { t } = useLocale();
		const appConfig = useAppConfig();
		const rootProps = useForwardProps(props, [
			"as",
			"defaultOpen",
			"open",
			"duration",
			"type"
		], emits);
		const ui = (0, vue_exports.computed)(() => tv({
			extend: virtual_nuxt__23build_2Fui_2Ftoast_default,
			...appConfig.ui?.toast || {}
		})({
			color: props.color,
			orientation: props.orientation,
			title: !!props.title || !!slots.title
		}));
		const rootRef = (0, vue_exports.useTemplateRef)("rootRef");
		const height = (0, vue_exports.ref)(0);
		__expose({ height });
		return (_ctx, _push, _parent, _attrs) => {
			_push((0, server_renderer_exports.ssrRenderComponent)((0, vue_exports.unref)(ToastRoot_default), (0, vue_exports.mergeProps)({
				ref_key: "rootRef",
				ref: rootRef
			}, (0, vue_exports.unref)(rootProps), {
				"data-orientation": (0, vue_exports.unref)(props).orientation,
				"data-slot": "root",
				class: ui.value.root({ class: [(0, vue_exports.unref)(props).ui?.root, (0, vue_exports.unref)(props).class] }),
				style: { "--height": height.value }
			}, _attrs), {
				default: (0, vue_exports.withCtx)(({ remaining, duration: totalDuration, open }, _push, _parent, _scopeId) => {
					if (_push) {
						(0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "leading", { ui: ui.value }, () => {
							if ((0, vue_exports.unref)(props).avatar) _push((0, server_renderer_exports.ssrRenderComponent)(_sfc_main$5, (0, vue_exports.mergeProps)({ size: (0, vue_exports.unref)(props).ui?.avatarSize || ui.value.avatarSize() }, (0, vue_exports.unref)(props).avatar, {
								"data-slot": "avatar",
								class: ui.value.avatar({ class: (0, vue_exports.unref)(props).ui?.avatar })
							}), null, _parent, _scopeId));
							else if ((0, vue_exports.unref)(props).icon) _push((0, server_renderer_exports.ssrRenderComponent)(_sfc_main$7, {
								name: (0, vue_exports.unref)(props).icon,
								"data-slot": "icon",
								class: ui.value.icon({ class: (0, vue_exports.unref)(props).ui?.icon })
							}, null, _parent, _scopeId));
							else _push(`<!---->`);
						}, _push, _parent, _scopeId);
						_push(`<div data-slot="wrapper" class="${(0, server_renderer_exports.ssrRenderClass)(ui.value.wrapper({ class: (0, vue_exports.unref)(props).ui?.wrapper }))}"${_scopeId}>`);
						if ((0, vue_exports.unref)(props).title || !!slots.title) _push((0, server_renderer_exports.ssrRenderComponent)((0, vue_exports.unref)(ToastTitle_default), {
							"data-slot": "title",
							class: ui.value.title({ class: (0, vue_exports.unref)(props).ui?.title })
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) (0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "title", {}, () => {
									if (typeof (0, vue_exports.unref)(props).title === "function") (0, server_renderer_exports.ssrRenderVNode)(_push, (0, vue_exports.createVNode)((0, vue_exports.resolveDynamicComponent)((0, vue_exports.unref)(props).title()), null, null), _parent, _scopeId);
									else if (typeof (0, vue_exports.unref)(props).title === "object") (0, server_renderer_exports.ssrRenderVNode)(_push, (0, vue_exports.createVNode)((0, vue_exports.resolveDynamicComponent)((0, vue_exports.unref)(props).title), null, null), _parent, _scopeId);
									else _push(`<!--[-->${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(props).title)}<!--]-->`);
								}, _push, _parent, _scopeId);
								else return [(0, vue_exports.renderSlot)(_ctx.$slots, "title", {}, () => [typeof (0, vue_exports.unref)(props).title === "function" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)((0, vue_exports.resolveDynamicComponent)((0, vue_exports.unref)(props).title()), { key: 0 })) : typeof (0, vue_exports.unref)(props).title === "object" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)((0, vue_exports.resolveDynamicComponent)((0, vue_exports.unref)(props).title), { key: 1 })) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 2 }, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(props).title), 1)], 64))])];
							}),
							_: 2
						}, _parent, _scopeId));
						else _push(`<!---->`);
						if ((0, vue_exports.unref)(props).description || !!slots.description) _push((0, server_renderer_exports.ssrRenderComponent)((0, vue_exports.unref)(ToastDescription_default), {
							"data-slot": "description",
							class: ui.value.description({ class: (0, vue_exports.unref)(props).ui?.description })
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) (0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "description", {}, () => {
									if (typeof (0, vue_exports.unref)(props).description === "function") (0, server_renderer_exports.ssrRenderVNode)(_push, (0, vue_exports.createVNode)((0, vue_exports.resolveDynamicComponent)((0, vue_exports.unref)(props).description()), null, null), _parent, _scopeId);
									else if (typeof (0, vue_exports.unref)(props).description === "object") (0, server_renderer_exports.ssrRenderVNode)(_push, (0, vue_exports.createVNode)((0, vue_exports.resolveDynamicComponent)((0, vue_exports.unref)(props).description), null, null), _parent, _scopeId);
									else _push(`<!--[-->${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(props).description)}<!--]-->`);
								}, _push, _parent, _scopeId);
								else return [(0, vue_exports.renderSlot)(_ctx.$slots, "description", {}, () => [typeof (0, vue_exports.unref)(props).description === "function" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)((0, vue_exports.resolveDynamicComponent)((0, vue_exports.unref)(props).description()), { key: 0 })) : typeof (0, vue_exports.unref)(props).description === "object" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)((0, vue_exports.resolveDynamicComponent)((0, vue_exports.unref)(props).description), { key: 1 })) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 2 }, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(props).description), 1)], 64))])];
							}),
							_: 2
						}, _parent, _scopeId));
						else _push(`<!---->`);
						if ((0, vue_exports.unref)(props).orientation === "vertical" && ((0, vue_exports.unref)(props).actions?.length || !!slots.actions)) {
							_push(`<div data-slot="actions" class="${(0, server_renderer_exports.ssrRenderClass)(ui.value.actions({ class: (0, vue_exports.unref)(props).ui?.actions }))}"${_scopeId}>`);
							(0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "actions", {}, () => {
								_push(`<!--[-->`);
								ssrRenderList((0, vue_exports.unref)(props).actions, ({ closeOnClick, ...action }, index) => {
									_push((0, server_renderer_exports.ssrRenderComponent)((0, vue_exports.unref)(ToastAction_default), {
										key: index,
										"alt-text": action.label || "Action",
										"close-on-click": closeOnClick,
										"as-child": "",
										onClick: () => {}
									}, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(_sfc_main$2, (0, vue_exports.mergeProps)({
												size: "xs",
												color: (0, vue_exports.unref)(props).color
											}, { ref_for: true }, action), null, _parent, _scopeId));
											else return [(0, vue_exports.createVNode)(_sfc_main$2, (0, vue_exports.mergeProps)({
												size: "xs",
												color: (0, vue_exports.unref)(props).color
											}, { ref_for: true }, action), null, 16, ["color"])];
										}),
										_: 2
									}, _parent, _scopeId));
								});
								_push(`<!--]-->`);
							}, _push, _parent, _scopeId);
							_push(`</div>`);
						} else _push(`<!---->`);
						_push(`</div>`);
						if ((0, vue_exports.unref)(props).orientation === "horizontal" && ((0, vue_exports.unref)(props).actions?.length || !!slots.actions) || (0, vue_exports.unref)(props).close) {
							_push(`<div data-slot="actions" class="${(0, server_renderer_exports.ssrRenderClass)(ui.value.actions({
								class: (0, vue_exports.unref)(props).ui?.actions,
								orientation: "horizontal"
							}))}"${_scopeId}>`);
							if ((0, vue_exports.unref)(props).orientation === "horizontal" && ((0, vue_exports.unref)(props).actions?.length || !!slots.actions)) (0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "actions", {}, () => {
								_push(`<!--[-->`);
								ssrRenderList((0, vue_exports.unref)(props).actions, ({ closeOnClick, ...action }, index) => {
									_push((0, server_renderer_exports.ssrRenderComponent)((0, vue_exports.unref)(ToastAction_default), {
										key: index,
										"alt-text": action.label || "Action",
										"close-on-click": closeOnClick,
										"as-child": "",
										onClick: () => {}
									}, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(_sfc_main$2, (0, vue_exports.mergeProps)({
												size: "xs",
												color: (0, vue_exports.unref)(props).color
											}, { ref_for: true }, action), null, _parent, _scopeId));
											else return [(0, vue_exports.createVNode)(_sfc_main$2, (0, vue_exports.mergeProps)({
												size: "xs",
												color: (0, vue_exports.unref)(props).color
											}, { ref_for: true }, action), null, 16, ["color"])];
										}),
										_: 2
									}, _parent, _scopeId));
								});
								_push(`<!--]-->`);
							}, _push, _parent, _scopeId);
							else _push(`<!---->`);
							if ((0, vue_exports.unref)(props).close || !!slots.close) _push((0, server_renderer_exports.ssrRenderComponent)((0, vue_exports.unref)(ToastClose_default), { "as-child": "" }, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) (0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "close", { ui: ui.value }, () => {
										if ((0, vue_exports.unref)(props).close) _push((0, server_renderer_exports.ssrRenderComponent)(_sfc_main$2, (0, vue_exports.mergeProps)({
											icon: (0, vue_exports.unref)(props).closeIcon || (0, vue_exports.unref)(appConfig).ui.icons.close,
											color: "neutral",
											variant: "link",
											"aria-label": (0, vue_exports.unref)(t)("toast.close")
										}, typeof (0, vue_exports.unref)(props).close === "object" ? (0, vue_exports.unref)(props).close : {}, {
											"data-slot": "close",
											class: ui.value.close({ class: (0, vue_exports.unref)(props).ui?.close }),
											onClick: () => {}
										}), null, _parent, _scopeId));
										else _push(`<!---->`);
									}, _push, _parent, _scopeId);
									else return [(0, vue_exports.renderSlot)(_ctx.$slots, "close", { ui: ui.value }, () => [(0, vue_exports.unref)(props).close ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(_sfc_main$2, (0, vue_exports.mergeProps)({
										key: 0,
										icon: (0, vue_exports.unref)(props).closeIcon || (0, vue_exports.unref)(appConfig).ui.icons.close,
										color: "neutral",
										variant: "link",
										"aria-label": (0, vue_exports.unref)(t)("toast.close")
									}, typeof (0, vue_exports.unref)(props).close === "object" ? (0, vue_exports.unref)(props).close : {}, {
										"data-slot": "close",
										class: ui.value.close({ class: (0, vue_exports.unref)(props).ui?.close }),
										onClick: (0, vue_exports.withModifiers)(() => {}, ["stop"])
									}), null, 16, [
										"icon",
										"aria-label",
										"class",
										"onClick"
									])) : (0, vue_exports.createCommentVNode)("", true)])];
								}),
								_: 2
							}, _parent, _scopeId));
							else _push(`<!---->`);
							_push(`</div>`);
						} else _push(`<!---->`);
						if ((0, vue_exports.unref)(props).progress && open && remaining > 0 && totalDuration) _push((0, server_renderer_exports.ssrRenderComponent)(_sfc_main$1, (0, vue_exports.mergeProps)({
							"model-value": remaining / totalDuration * 100,
							color: (0, vue_exports.unref)(props).color
						}, typeof (0, vue_exports.unref)(props).progress === "object" ? (0, vue_exports.unref)(props).progress : {}, {
							size: "sm",
							"data-slot": "progress",
							class: ui.value.progress({ class: (0, vue_exports.unref)(props).ui?.progress })
						}), null, _parent, _scopeId));
						else _push(`<!---->`);
					} else return [
						(0, vue_exports.renderSlot)(_ctx.$slots, "leading", { ui: ui.value }, () => [(0, vue_exports.unref)(props).avatar ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(_sfc_main$5, (0, vue_exports.mergeProps)({
							key: 0,
							size: (0, vue_exports.unref)(props).ui?.avatarSize || ui.value.avatarSize()
						}, (0, vue_exports.unref)(props).avatar, {
							"data-slot": "avatar",
							class: ui.value.avatar({ class: (0, vue_exports.unref)(props).ui?.avatar })
						}), null, 16, ["size", "class"])) : (0, vue_exports.unref)(props).icon ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(_sfc_main$7, {
							key: 1,
							name: (0, vue_exports.unref)(props).icon,
							"data-slot": "icon",
							class: ui.value.icon({ class: (0, vue_exports.unref)(props).ui?.icon })
						}, null, 8, ["name", "class"])) : (0, vue_exports.createCommentVNode)("", true)]),
						(0, vue_exports.createVNode)("div", {
							"data-slot": "wrapper",
							class: ui.value.wrapper({ class: (0, vue_exports.unref)(props).ui?.wrapper })
						}, [
							(0, vue_exports.unref)(props).title || !!slots.title ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)((0, vue_exports.unref)(ToastTitle_default), {
								key: 0,
								"data-slot": "title",
								class: ui.value.title({ class: (0, vue_exports.unref)(props).ui?.title })
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.renderSlot)(_ctx.$slots, "title", {}, () => [typeof (0, vue_exports.unref)(props).title === "function" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)((0, vue_exports.resolveDynamicComponent)((0, vue_exports.unref)(props).title()), { key: 0 })) : typeof (0, vue_exports.unref)(props).title === "object" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)((0, vue_exports.resolveDynamicComponent)((0, vue_exports.unref)(props).title), { key: 1 })) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 2 }, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(props).title), 1)], 64))])]),
								_: 3
							}, 8, ["class"])) : (0, vue_exports.createCommentVNode)("", true),
							(0, vue_exports.unref)(props).description || !!slots.description ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)((0, vue_exports.unref)(ToastDescription_default), {
								key: 1,
								"data-slot": "description",
								class: ui.value.description({ class: (0, vue_exports.unref)(props).ui?.description })
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.renderSlot)(_ctx.$slots, "description", {}, () => [typeof (0, vue_exports.unref)(props).description === "function" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)((0, vue_exports.resolveDynamicComponent)((0, vue_exports.unref)(props).description()), { key: 0 })) : typeof (0, vue_exports.unref)(props).description === "object" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)((0, vue_exports.resolveDynamicComponent)((0, vue_exports.unref)(props).description), { key: 1 })) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 2 }, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(props).description), 1)], 64))])]),
								_: 3
							}, 8, ["class"])) : (0, vue_exports.createCommentVNode)("", true),
							(0, vue_exports.unref)(props).orientation === "vertical" && ((0, vue_exports.unref)(props).actions?.length || !!slots.actions) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
								key: 2,
								"data-slot": "actions",
								class: ui.value.actions({ class: (0, vue_exports.unref)(props).ui?.actions })
							}, [(0, vue_exports.renderSlot)(_ctx.$slots, "actions", {}, () => [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(props).actions, ({ closeOnClick, ...action }, index) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)((0, vue_exports.unref)(ToastAction_default), {
									key: index,
									"alt-text": action.label || "Action",
									"close-on-click": closeOnClick,
									"as-child": "",
									onClick: (0, vue_exports.withModifiers)(() => {}, ["stop"])
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(_sfc_main$2, (0, vue_exports.mergeProps)({
										size: "xs",
										color: (0, vue_exports.unref)(props).color
									}, { ref_for: true }, action), null, 16, ["color"])]),
									_: 2
								}, 1032, [
									"alt-text",
									"close-on-click",
									"onClick"
								]);
							}), 128))])], 2)) : (0, vue_exports.createCommentVNode)("", true)
						], 2),
						(0, vue_exports.unref)(props).orientation === "horizontal" && ((0, vue_exports.unref)(props).actions?.length || !!slots.actions) || (0, vue_exports.unref)(props).close ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
							key: 0,
							"data-slot": "actions",
							class: ui.value.actions({
								class: (0, vue_exports.unref)(props).ui?.actions,
								orientation: "horizontal"
							})
						}, [(0, vue_exports.unref)(props).orientation === "horizontal" && ((0, vue_exports.unref)(props).actions?.length || !!slots.actions) ? (0, vue_exports.renderSlot)(_ctx.$slots, "actions", {}, () => [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(props).actions, ({ closeOnClick, ...action }, index) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)((0, vue_exports.unref)(ToastAction_default), {
								key: index,
								"alt-text": action.label || "Action",
								"close-on-click": closeOnClick,
								"as-child": "",
								onClick: (0, vue_exports.withModifiers)(() => {}, ["stop"])
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(_sfc_main$2, (0, vue_exports.mergeProps)({
									size: "xs",
									color: (0, vue_exports.unref)(props).color
								}, { ref_for: true }, action), null, 16, ["color"])]),
								_: 2
							}, 1032, [
								"alt-text",
								"close-on-click",
								"onClick"
							]);
						}), 128))], void 0, 0) : (0, vue_exports.createCommentVNode)("", true), (0, vue_exports.unref)(props).close || !!slots.close ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)((0, vue_exports.unref)(ToastClose_default), {
							key: 1,
							"as-child": ""
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.renderSlot)(_ctx.$slots, "close", { ui: ui.value }, () => [(0, vue_exports.unref)(props).close ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(_sfc_main$2, (0, vue_exports.mergeProps)({
								key: 0,
								icon: (0, vue_exports.unref)(props).closeIcon || (0, vue_exports.unref)(appConfig).ui.icons.close,
								color: "neutral",
								variant: "link",
								"aria-label": (0, vue_exports.unref)(t)("toast.close")
							}, typeof (0, vue_exports.unref)(props).close === "object" ? (0, vue_exports.unref)(props).close : {}, {
								"data-slot": "close",
								class: ui.value.close({ class: (0, vue_exports.unref)(props).ui?.close }),
								onClick: (0, vue_exports.withModifiers)(() => {}, ["stop"])
							}), null, 16, [
								"icon",
								"aria-label",
								"class",
								"onClick"
							])) : (0, vue_exports.createCommentVNode)("", true)])]),
							_: 3
						})) : (0, vue_exports.createCommentVNode)("", true)], 2)) : (0, vue_exports.createCommentVNode)("", true),
						(0, vue_exports.unref)(props).progress && open && remaining > 0 && totalDuration ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(_sfc_main$1, (0, vue_exports.mergeProps)({
							key: 1,
							"model-value": remaining / totalDuration * 100,
							color: (0, vue_exports.unref)(props).color
						}, typeof (0, vue_exports.unref)(props).progress === "object" ? (0, vue_exports.unref)(props).progress : {}, {
							size: "sm",
							"data-slot": "progress",
							class: ui.value.progress({ class: (0, vue_exports.unref)(props).ui?.progress })
						}), null, 16, [
							"model-value",
							"color",
							"class"
						])) : (0, vue_exports.createCommentVNode)("", true)
					];
				}),
				_: 3
			}, _parent));
		};
	}
};
var _sfc_setup = _sfc_main.setup;
_sfc_main.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("../../../node_modules/.pnpm/@nuxt+ui@4.13.1_0a2d12752ee42cec88d0a9178a620b40/node_modules/@nuxt/ui/dist/runtime/components/Toast.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};

export { _sfc_main as default };
//# sourceMappingURL=Toast-DsCKEQU2.mjs.map
