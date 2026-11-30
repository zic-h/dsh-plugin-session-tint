/*!
 * dsh-plugin-session-tint — Client half.
 *
 * 1. Default color: every left-sidebar session row gets a color wash whose hue
 *    is a stable hash of the Session id, so a conversation keeps its color
 *    across reloads, reordering, and new workspaces.
 * 2. Manual color: right-clicking a session (or opening its "..." menu) shows a
 *    "Session color" row with the six palette colors, a chip that opens the
 *    native color picker for any other color, and "automatic". A pick is stored
 *    per Session id in this browser and "automatic" clears it again.
 * 3. Strength: one global step (soft / medium / strong) sits in the same color
 *    row and decides how strong every wash is. The menu swatches show the
 *    composite result at that strength, so a pick matches what lands on the row.
 *
 * The wash is painted with `background-image` only, so it never touches the
 * row's `background-color`, which the shipped stylesheet uses for hover, an open
 * menu, the current Session, and drag hints. Everything is declarative: one
 * `<style>` occupant in `sidebar.footer.action` and one menu row in
 * `sidebar.workspaces.session.menu.item`. No DOM scanning, no inline styles on
 * host nodes, and both surfaces disappear when the bundle is disabled.
 */
window.__ModuleLoader__.load({
  id: 'dsh-plugin-session-tint',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const PACKAGE = 'dsh-plugin-session-tint'
    const CSS_ID = PACKAGE + '/session-tint.css'
    const STATE_KEY = PACKAGE + '/state/v1'
    const LEGACY_KEY = PACKAGE + '/overrides/v1'
    const NS = 'sessionTint'

    /**
     * A Session row. `role="treeitem"` raises specificity above the row's own
     * hashed CSS-module rules, while the `session:` prefix keeps workspace
     * header rows (`workspace:<id>`) and the list's overflow button untouched.
     */
    const ROW = '[role="treeitem"][data-row-key^="session:"]'

    /** Cooler hues first; the two warm ones stay muted so they read as tints, not statuses. */
    const PALETTE = [
      { rgb: [99, 102, 241], label: 'color.indigo' }, // indigo
      { rgb: [13, 148, 136], label: 'color.teal' }, // teal
      { rgb: [14, 165, 233], label: 'color.sky' }, // sky
      { rgb: [139, 92, 246], label: 'color.violet' }, // violet
      { rgb: [196, 150, 56], label: 'color.gold' }, // muted gold
      { rgb: [216, 110, 140], label: 'color.rose' }, // dusty rose
    ]

    /** The palette as `#rrggbb`, which is also the stored form of every pick. */
    const PRESET_HEX = PALETTE.map(function (entry) {
      return rgbToHex(entry.rgb)
    })

    /** Strength steps offered in Settings → General. */
    const INTENSITIES = [
      { id: 'soft', label: 'intensity.soft' },
      { id: 'medium', label: 'intensity.medium' },
      { id: 'strong', label: 'intensity.strong' },
    ]
    const DEFAULT_INTENSITY = 'medium'

    /**
     * Tint alpha per color scheme and strength step. The wash is an alpha layer
     * over the sidebar fill, so these are the only numbers that decide how close
     * a row looks to the saturated swatch that picked it.
     */
    const ALPHA = {
      light: { soft: 0.14, medium: 0.26, strong: 0.46 },
      dark: { soft: 0.22, medium: 0.36, strong: 0.56 },
    }

    /**
     * Sidebar surface the wash sits on; the preview dots mix against it. The
     * literal fallback is per scheme, because the token may not resolve outside
     * the sidebar (the menu is portalled to the frame).
     */
    const LIGHT_FILL = 'var(--dsw-specific-sidebar-fill,#f2f3f5)'
    const DARK_FILL = 'var(--dsw-specific-sidebar-fill,#1a1b1e)'

    const EN = {
      'color.label': 'Session color',
      'color.default': 'Automatic color',
      'color.custom': 'Custom color',
      'color.indigo': 'Indigo',
      'color.teal': 'Teal',
      'color.sky': 'Sky blue',
      'color.violet': 'Violet',
      'color.gold': 'Gold',
      'color.rose': 'Rose',
      'color.recent': 'Recent color',
      'intensity.title': 'Session tint strength',
      'intensity.soft': 'Soft',
      'intensity.medium': 'Medium',
      'intensity.strong': 'Strong',
    }

    const ZH = {
      'color.label': '会话颜色',
      'color.default': '自动配色',
      'color.custom': '自定义颜色',
      'color.indigo': '靛蓝',
      'color.teal': '青绿',
      'color.sky': '天蓝',
      'color.violet': '紫罗兰',
      'color.gold': '暗金',
      'color.rose': '藕粉',
      'color.recent': '最近使用',
      'intensity.title': '会话底色深浅',
      'intensity.soft': '淡',
      'intensity.medium': '中',
      'intensity.strong': '浓',
    }

    /** Dictionaries for every built-in locale; untranslated ones fall back to English. */
    const DICTS = { en: EN, zh: ZH, ja: EN, es: EN, fr: EN, de: EN, ru: EN, pt: EN }

    /**
     * The stylesheets. Each surface renders its own `<style>`, so neither depends
     * on the other being mounted: the sidebar rows and the session-menu color row
     * each carry what they need. A token without a literal fallback would drop the
     * whole declaration that uses it, so all of them have one. The paint rule also
     * reads a custom property that the per-Session rules declare, so an
     * unaccounted Session stays clear.
     */
    const PAINT_CSS = ROW + '{background-image:linear-gradient('
      + 'var(--dsh-session-tint,transparent),var(--dsh-session-tint,transparent))}'

    /**
     * Session-menu color row. This surface carries its own stylesheet, so it
     * never depends on the sidebar footer being mounted.
     */
    const MENU_CSS = [
      '.dshsit-group{box-sizing:border-box;display:flex;flex-direction:column;gap:6px;'
        + 'margin-top:2px;padding:8px;border-top:.5px solid var(--dsw-alias-border-l1,#e6e8ee)}',
      '.dshsit-caption{color:var(--dsw-alias-label-caption,#8b93a3);font-size:11px;line-height:16px}',
      '.dshsit-head{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:22px}',
      '.dshsit-segments{display:inline-flex;flex:none;gap:2px;padding:2px;'
        + 'border-radius:var(--dsw-radius-md,10px);background:var(--dsw-alias-bg-module-platform,#f1f2f5)}',
      '.dshsit-segment{min-width:32px;height:22px;padding:0 7px;border:0;'
        + 'border-radius:var(--dsw-radius-sm,8px);background:transparent;font:inherit;font-size:11px;'
        + 'line-height:16px;color:var(--dsw-alias-label-secondary,#6f7683);cursor:pointer}',
      '.dshsit-segment[aria-pressed=true]{background:var(--dsw-alias-bg-layer-1,#fff);'
        + 'color:var(--dsw-alias-label-primary,#1f2328);font-weight:500;'
        + 'box-shadow:inset 0 0 0 .5px var(--dsw-alias-border-l2,#d8dde6)}',
      '@media (hover:hover){.dshsit-segment[aria-pressed=false]:hover{'
        + 'color:var(--dsw-alias-label-primary,#1f2328)}}',
      '.dshsit-segment:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#6366f1);'
        + 'outline-offset:-2px}',
      '.dshsit-swatches{display:flex;flex-wrap:wrap;align-items:center;gap:7px}',
      '.dshsit-swatch{box-sizing:border-box;flex:none;display:inline-flex;align-items:center;'
        + 'justify-content:center;width:22px;height:22px;padding:0;border-radius:999px;cursor:pointer;'
        + 'border:.5px solid var(--dsw-alias-border-l2,#d8dde6);background:transparent;'
        + 'color:var(--dsw-alias-label-secondary,#6f7683)}',
      '.dshsit-swatch[data-auto=true]{border-style:dashed}',
      // Composite preview inside a chip: what the row will actually look like.
      '.dshsit-preview{display:block;width:9px;height:9px;border-radius:999px;box-sizing:border-box;'
        + 'border:.5px solid rgba(127,127,127,.35)}',
      '.dshsit-custom{position:relative;overflow:hidden}',
      '.dshsit-custom-fill{position:absolute;inset:0;border-radius:999px;'
        + 'background:conic-gradient(from 210deg,#ef5350,#f5b301,#66bb6a,#29b6f6,#7e57c2,#ef5350)}',
      '.dshsit-custom > .dshsit-preview{position:relative}',
      '.dshsit-color-input{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:0;'
        + 'border:0;opacity:0;pointer-events:none;background:transparent}',
      // Hover stays above the base chip but below the active ring.
      '@media (hover:hover){.dshsit-swatch:hover{outline:2px solid var(--dsw-alias-border-l3,#c6ccd8);'
        + 'outline-offset:1px}}',
      '.dshsit-swatch[data-active=true],.dshsit-swatch[data-active=true]:hover{'
        + 'outline:2px solid var(--dsw-alias-brand-primary,#6366f1);outline-offset:1px}',
      '.dshsit-swatch:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#6366f1);'
        + 'outline-offset:2px}',
    ].join('\n')

    /**
     * FNV-1a over the Session id: stable, well spread for UUID-shaped ids.
     * @param id - Session id.
     * @returns palette index.
     */
    function paletteIndex(id) {
      let hash = 0x811c9dc5
      for (let index = 0; index < id.length; index += 1) {
        hash ^= id.charCodeAt(index)
        hash = Math.imul(hash, 0x01000193) >>> 0
      }
      return hash % PALETTE.length
    }

    /**
     * Parse `#rrggbb` (with or without the hash).
     * @param value - candidate color.
     * @returns `[r, g, b]` or null.
     */
    function hexToRgb(value) {
      if (typeof value !== 'string') return null
      const digits = value.trim().replace(/^#/, '')
      if (!/^[0-9a-f]{6}$/i.test(digits)) return null
      return [
        parseInt(digits.slice(0, 2), 16),
        parseInt(digits.slice(2, 4), 16),
        parseInt(digits.slice(4, 6), 16),
      ]
    }

    /**
     * @param rgb - three 0–255 channels.
     * @returns canonical lowercase `#rrggbb`.
     */
    function rgbToHex(rgb) {
      return '#' + rgb.map(function (channel) {
        return channel.toString(16).padStart(2, '0')
      }).join('')
    }

    /**
     * Normalize one stored pick. A number is a palette index written by an older
     * version of this plugin; a string must be a usable hex color.
     * @param value - stored value.
     * @returns canonical hex, or null when unusable.
     */
    function normalizePick(value) {
      if (typeof value === 'number') {
        const entry = Number.isInteger(value) ? PALETTE[value] : undefined
        return entry === undefined ? null : rgbToHex(entry.rgb)
      }
      const rgb = hexToRgb(value)
      return rgb === null ? null : rgbToHex(rgb)
    }

    /**
     * Keep only usable picks.
     * @param value - candidate record.
     * @returns a Session id → `#rrggbb` record.
     */
    function normalizeColors(value) {
      const clean = {}
      if (value === null || typeof value !== 'object') return clean
      for (const [sessionId, stored] of Object.entries(value)) {
        const hex = normalizePick(stored)
        if (hex !== null) clean[sessionId] = hex
      }
      return clean
    }

    /**
     * @param value - candidate strength id.
     * @returns a known strength id, else the default.
     */
    function normalizeIntensity(value) {
      // The first build named the lightest step `light`; keep old saves working.
      const id = value === 'light' ? 'soft' : value
      return INTENSITIES.some(function (entry) {
        return entry.id === id
      }) ? id : DEFAULT_INTENSITY
    }

    /**
     * Read the stored state, migrating the first release's bare color map.
     * @returns `{ intensity, colors }`.
     */
    function readState() {
      const empty = { intensity: DEFAULT_INTENSITY, colors: {}, recent: null }
      try {
        const raw = window.localStorage.getItem(STATE_KEY)
        if (raw !== null) {
          const parsed = JSON.parse(raw)
          if (parsed === null || typeof parsed !== 'object') return empty
          return {
            intensity: normalizeIntensity(parsed.intensity),
            colors: normalizeColors(parsed.colors),
            recent: normalizePick(parsed.recent),
          }
        }
        const legacy = window.localStorage.getItem(LEGACY_KEY)
        if (legacy !== null) {
          return {
            intensity: DEFAULT_INTENSITY,
            colors: normalizeColors(JSON.parse(legacy)),
            recent: null,
          }
        }
      } catch {
        return empty
      }
      return empty
    }

    /**
     * Persist the state; storage being unavailable must not break the UI.
     * @param value - `{ intensity, colors }`.
     * @returns whether the write reached storage.
     */
    function writeState(value) {
      try {
        window.localStorage.setItem(STATE_KEY, JSON.stringify(value))
        return true
      } catch {
        return false
      }
    }

    /**
     * Compare two states by value, so a storage event that changes nothing does
     * not re-render the sidebar stylesheet.
     * @param left - first state.
     * @param right - second state.
     * @returns whether both hold the same strength and picks.
     */
    function sameState(left, right) {
      if (left.intensity !== right.intensity) return false
      if (left.recent !== right.recent) return false
      const leftKeys = Object.keys(left.colors)
      if (leftKeys.length !== Object.keys(right.colors).length) return false
      for (const key of leftKeys) {
        if (left.colors[key] !== right.colors[key]) return false
      }
      return true
    }

    /**
     * Small external store shared by the stylesheet and the menu row.
     * @returns read/subscribe/write operations over the stored state.
     */
    function createStateStore() {
      let value = readState()
      const listeners = new Set()
      const emit = function () {
        for (const listener of [...listeners]) listener()
      }
      // After a failed write the stored state is stale, so later writes must
      // merge from memory instead of re-reading storage and dropping the change.
      let memoryOnly = false
      const baseline = function () {
        return memoryOnly ? value : readState()
      }
      const commit = function (next) {
        memoryOnly = !writeState(next)
        value = next
        emit()
      }
      return {
        get() {
          return value
        },
        subscribe(listener) {
          listeners.add(listener)
          return function () {
            listeners.delete(listener)
          }
        },
        /** Re-read storage after another page wrote it. */
        reload() {
          const next = readState()
          if (sameState(next, value)) return
          value = next
          emit()
        },
        /**
         * Store a pick, or remove it for `null` (automatic). Storage is re-read
         * first so a second tab's changes are merged rather than overwritten.
         * @param sessionId - target Session.
         * @param hex - `#rrggbb`, or null to fall back to the hashed color.
         * @param fromPicker - whether the color came from the native picker, in
         *   which case it also becomes the row's "recent" swatch.
         */
        choose(sessionId, hex, fromPicker) {
          const current = baseline()
          const colors = { ...current.colors }
          if (hex === null) delete colors[sessionId]
          else colors[sessionId] = hex
          const recent = fromPicker === true && hex !== null ? hex : current.recent
          commit({ intensity: current.intensity, colors, recent })
        },
        /**
         * Store the global strength step.
         * @param id - `light` | `medium` | `strong`.
         */
        setIntensity(id) {
          if (!INTENSITIES.some(function (entry) { return entry.id === id })) return
          const current = baseline()
          commit({ intensity: id, colors: current.colors, recent: current.recent })
        },
      }
    }

    /**
     * @param scheme - active color scheme.
     * @param intensity - stored strength step.
     * @returns the tint alpha for this combination.
     */
    function alphaOf(scheme, intensity) {
      const perScheme = ALPHA[scheme] === undefined ? ALPHA.light : ALPHA[scheme]
      return perScheme[intensity] === undefined ? perScheme[DEFAULT_INTENSITY] : perScheme[intensity]
    }

    /**
     * Solid color a wash produces over the sidebar fill — the value the menu
     * swatches preview with. Uses `color-mix` so the exact theme surface decides.
     * @param hex - picked color.
     * @param alpha - 0–1 tint alpha.
     * @returns a CSS color value.
     */
    function washColor(hex, alpha, scheme) {
      const fill = scheme === 'dark' ? DARK_FILL : LIGHT_FILL
      return 'color-mix(in srgb,' + hex + ' ' + Math.round(alpha * 100) + '%,' + fill + ')'
    }

    /**
     * Build the whole stylesheet: static rules plus one tint rule per Session.
     * @param items - `WorkspaceSnapshot['items']`.
     * @param colors - stored picks.
     * @param alpha - tint alpha for the current scheme and strength.
     * @returns CSS text.
     */
    function stylesheet(items, colors, alpha) {
      const parts = [PAINT_CSS]
      const resolved = new Map()
      const list = Array.isArray(items) ? items : []
      for (const workspace of list) {
        if (workspace === null || typeof workspace !== 'object') continue
        const sessionIds = Array.isArray(workspace.sessionIds) ? workspace.sessionIds : []
        for (const sessionId of sessionIds) {
          if (typeof sessionId !== 'string' || resolved.has(sessionId)) continue
          resolved.set(sessionId, PALETTE[paletteIndex(sessionId)].rgb)
        }
      }
      // Stored picks win, and also cover Sessions the snapshot does not list yet.
      for (const [sessionId, hex] of Object.entries(colors)) {
        const rgb = hexToRgb(hex)
        if (rgb !== null) resolved.set(sessionId, rgb)
      }
      for (const [sessionId, rgb] of resolved) {
        // JSON.stringify keeps ids with quotes or backslashes valid selectors.
        parts.push(
          '[data-row-key=' + JSON.stringify('session:' + sessionId) + ']{'
            + '--dsh-session-tint:rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + alpha + ')}',
        )
      }
      return parts.join('\n')
    }

    /**
     * Resolve the active color scheme; a missing service must not blank a slot.
     * @param ctx - plugin context.
     * @returns `'light' | 'dark'`.
     */
    function readScheme(ctx) {
      try {
        const snapshot = ctx.theme.getTheme()
        const scheme = snapshot && snapshot.active ? snapshot.active.colorScheme : undefined
        return scheme === 'dark' ? 'dark' : 'light'
      } catch {
        return 'light'
      }
    }

    /**
     * Subscribe to the theme service so a light/dark switch regenerates the alpha.
     * @param ctx - plugin context.
     * @returns `'light' | 'dark'`.
     */
    function useColorScheme(ctx) {
      const subscribe = React.useCallback(function (onChange) {
        try {
          const dispose = ctx.on('theme/change', onChange)
          return function () {
            if (typeof dispose === 'function') dispose()
          }
        } catch {
          return function () {}
        }
      }, [])
      const getSnapshot = React.useCallback(function () {
        return readScheme(ctx)
      }, [])
      return React.useSyncExternalStore(subscribe, getSnapshot)
    }

    /**
     * Bound translator for the plugin's namespace, re-created on a locale switch.
     * @param ctx - plugin context.
     * @returns a translate function.
     */
    function useTranslate(ctx) {
      const subscribe = React.useCallback(function (onChange) {
        try {
          const dispose = ctx.locale.subscribe(onChange)
          return function () {
            if (typeof dispose === 'function') dispose()
          }
        } catch {
          return function () {}
        }
      }, [])
      const getSnapshot = React.useCallback(function () {
        try {
          return ctx.locale.getLocale()
        } catch {
          return null
        }
      }, [])
      const snapshot = React.useSyncExternalStore(subscribe, getSnapshot)
      return React.useMemo(function () {
        const fallback = function (key) {
          return Object.prototype.hasOwnProperty.call(EN, key) ? EN[key] : key
        }
        try {
          const bound = ctx.locale.bind(NS)
          // Probe once: an unresolved namespace would otherwise print raw keys.
          if (typeof bound === 'function' && bound('color.label') !== 'color.label') return bound
        } catch {
          // Fall through to the English dictionary.
        }
        return fallback
      }, [snapshot])
    }

    /**
     * @param translate - bound translator.
     * @param key - dictionary key.
     * @returns localized text, never throwing inside a slot.
     */
    function labelOf(translate, key) {
      try {
        return translate(key)
      } catch {
        return Object.prototype.hasOwnProperty.call(EN, key) ? EN[key] : key
      }
    }

    /** @returns the circular-arrow glyph used by the "automatic" swatch. */
    function automaticGlyph() {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: 11,
        height: 11,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.6,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        focusable: 'false',
      },
        h('path', { d: 'M12.6 8a4.6 4.6 0 1 1-1.42-3.31' }),
        h('path', { d: 'M12.7 2.1v3.1h-3.1' }),
      )
    }

    /**
     * Build the stylesheet occupant for this plugin instance.
     * @param ctx - plugin context, closed over for the theme service.
     * @param store - shared state store.
     * @returns a slot component.
     */
    function createStylesComponent(ctx, store) {
      return function SessionTintStyles(props) {
        const scheme = useColorScheme(ctx)
        const state = React.useSyncExternalStore(store.subscribe, store.get)
        // Standard slot prop: the workspace projection. A missing hook (older
        // host) leaves every row untinted rather than throwing inside the slot.
        const useWorkspaces = props.useWorkspaces
        const items = typeof useWorkspaces === 'function'
          ? useWorkspaces(function (snapshot) { return snapshot.items })
          : null
        const css = React.useMemo(function () {
          return stylesheet(items, state.colors, alphaOf(scheme, state.intensity))
        }, [items, state, scheme])
        return h('style', { 'data-plugin': PACKAGE, 'data-plugin-css': CSS_ID + '/rows' }, css)
      }
    }

    /**
     * Build the Session-menu occupant: a caption, one swatch per palette color
     * with a composite preview, a custom-color chip, and an "automatic" chip.
     * @param ctx - plugin context.
     * @param store - shared state store.
     * @returns a slot component.
     */
    function createColorRow(ctx, store) {
      return function SessionColorRow(props) {
        const t = useTranslate(ctx)
        const scheme = useColorScheme(ctx)
        const state = React.useSyncExternalStore(store.subscribe, store.get)
        const alpha = alphaOf(scheme, state.intensity)
        const sessionId = props.sessionId
        const useMenuOpenState = props.useMenuOpenState
        // The owner binds its menu open-state pair into this hook; the row only
        // renders while the menu is open, so it reads it for the setter.
        const menuState = typeof useMenuOpenState === 'function' ? useMenuOpenState() : null
        const closeMenu = React.useCallback(function () {
          if (Array.isArray(menuState) && typeof menuState[1] === 'function') menuState[1](false)
        }, [menuState])
        const chosen = typeof state.colors[sessionId] === 'string' ? state.colors[sessionId] : null
        // The color most recently taken from the native picker replaces the
        // sixth preset, so it stays one click away for every Session.
        const recent = typeof state.recent === 'string' ? state.recent : null
        const fixedHex = PRESET_HEX.slice(0, PALETTE.length - 1)
        const candidates = fixedHex.map(function (hex, index) {
          return { hex, label: PALETTE[index].label }
        })
        if (recent !== null && fixedHex.indexOf(recent) === -1) {
          candidates.push({ hex: recent, label: 'color.recent' })
        } else {
          candidates.push({
            hex: PRESET_HEX[PALETTE.length - 1],
            label: PALETTE[PALETTE.length - 1].label,
          })
        }
        const customActive = chosen !== null && candidates.every(function (entry) {
          return entry.hex !== chosen
        })
        const automaticHex = rgbToHex(PALETTE[typeof sessionId === 'string' ? paletteIndex(sessionId) : 0].rgb)
        const colorInput = React.useRef(null)
        const lastApply = React.useRef(0)
        const label = function (key) {
          return labelOf(t, key)
        }
        const pick = function (hex, fromPicker) {
          store.choose(sessionId, hex, fromPicker === true)
          // Close so the wash this row just changed becomes visible.
          closeMenu()
        }
        const applyColor = function (hex) {
          const value = normalizePick(hex)
          if (value !== null) store.choose(sessionId, value, true)
        }
        const openPicker = function (event) {
          event.stopPropagation()
          const node = colorInput.current
          if (node === null) return
          try {
            if (typeof node.showPicker === 'function') {
              node.showPicker()
              return
            }
          } catch {
            // Fall through to a plain click on the input.
          }
          node.click()
        }
        // React's synthetic `onChange` for a color input maps to the native
        // `input` event, so the committed value is read back through the real
        // `change` event. The picker owns the value while it is open; the menu is
        // deliberately not closed here, because unmounting the input mid-drag
        // would discard the choice.
        React.useEffect(function () {
          const node = colorInput.current
          if (node === null) return undefined
          const commit = function () {
            applyColor(node.value)
          }
          node.addEventListener('change', commit)
          return function () {
            node.removeEventListener('change', commit)
          }
        }, [sessionId, store])

        const swatches = candidates.map(function (entry) {
          const name = label(entry.label)
          const active = chosen === entry.hex
          return h('button', {
            key: entry.hex,
            type: 'button',
            role: 'menuitemradio',
            'aria-checked': active,
            'aria-label': name,
            title: name,
            className: 'dshsit-swatch',
            'data-active': active ? 'true' : undefined,
            style: { backgroundColor: entry.hex },
            onClick: function (event) {
              event.stopPropagation()
              pick(entry.hex)
            },
          }, h('span', {
            className: 'dshsit-preview',
            'aria-hidden': 'true',
            style: { backgroundColor: washColor(entry.hex, alpha, scheme) },
          }))
        })

        // Any color the six presets cannot express. The chip is a real menu item
        // (so arrow keys and Enter reach it) that opens the native picker; the
        // rainbow keeps saying "this opens a picker" while the inner preview
        // shows what the row will look like.
        swatches.push(h('button', {
          key: 'custom',
          type: 'button',
          role: 'menuitemradio',
          'aria-checked': customActive,
          'aria-label': label('color.custom'),
          title: label('color.custom'),
          className: 'dshsit-swatch dshsit-custom',
          'data-active': customActive ? 'true' : undefined,
          onClick: openPicker,
        },
          h('span', { className: 'dshsit-custom-fill', 'aria-hidden': 'true' }),
          customActive
            ? h('span', {
              className: 'dshsit-preview',
              'aria-hidden': 'true',
              style: { backgroundColor: washColor(chosen, alpha, scheme) },
            })
            : null,
          h('input', {
            type: 'color',
            ref: colorInput,
            className: 'dshsit-color-input',
            tabIndex: -1,
            'aria-hidden': 'true',
            // Uncontrolled: the native picker owns the value while it is open,
            // and the commit above reads it back.
            defaultValue: chosen === null ? automaticHex : chosen,
            onInput: function (event) {
              // Live preview while dragging, throttled so a long drag does not
              // rebuild the sidebar stylesheet on every frame.
              const now = Date.now()
              if (now - lastApply.current < 80) return
              lastApply.current = now
              applyColor(event.currentTarget.value)
            },
          }),
        ))

        swatches.push(h('button', {
          key: 'automatic',
          type: 'button',
          role: 'menuitemradio',
          'aria-checked': chosen === null,
          'aria-label': label('color.default'),
          title: label('color.default'),
          className: 'dshsit-swatch',
          'data-auto': 'true',
          'data-active': chosen === null ? 'true' : undefined,
          style: { backgroundColor: washColor(automaticHex, alpha, scheme) },
          onClick: function (event) {
            event.stopPropagation()
            pick(null)
          },
        }, automaticGlyph()))

        return h(React.Fragment, null,
          h('style', { 'data-plugin': PACKAGE, 'data-plugin-css': CSS_ID + '/menu' }, MENU_CSS),
          h('div', {
            className: 'dshsit-group',
            role: 'group',
            'aria-label': label('color.label'),
          },
            h('div', { className: 'dshsit-head' },
              h('div', { className: 'dshsit-caption', 'aria-hidden': 'true' }, label('color.label')),
              h('div', {
                className: 'dshsit-segments',
                role: 'group',
                'aria-label': label('intensity.title'),
              }, INTENSITIES.map(function (entry) {
                return h('button', {
                  key: entry.id,
                  type: 'button',
                  className: 'dshsit-segment',
                  'aria-pressed': state.intensity === entry.id,
                  title: label(entry.label),
                  onClick: function (event) {
                    event.stopPropagation()
                    store.setIntensity(entry.id)
                  },
                }, label(entry.label))
              })),
            ),
            h('div', { className: 'dshsit-swatches' }, swatches),
          ),
        )
      }
    }

    /**
     * Register both surfaces, the dictionaries, and cross-tab sync.
     * @param ctx - plugin context.
     */
    function apply(ctx) {
      const store = createStateStore()
      ctx.effect(function () {
        let dispose = null
        try {
          dispose = ctx.locale.register(NS, DICTS)
        } catch {
          // Every surface falls back to the English dictionary.
        }
        return function () {
          if (typeof dispose === 'function') dispose()
        }
      }, 'session-tint: dictionaries')
      ctx.effect(function () {
        const onStorage = function (event) {
          if (event.key === null || event.key === STATE_KEY) store.reload()
        }
        window.addEventListener('storage', onStorage)
        return function () {
          window.removeEventListener('storage', onStorage)
        }
      }, 'session-tint: storage sync')

      const SessionTintStyles = createStylesComponent(ctx, store)
      const SessionColorRow = createColorRow(ctx, store)

      ctx.slots.inject('sidebar.footer.action', function () {
        return ctx.slots.register({
          name: 'sidebar.footer.action',
          id: 'session-tint',
          order: 50,
        }, SessionTintStyles)
      })
      ctx.slots.inject('sidebar.workspaces.session.menu.item', function () {
        return ctx.slots.register({
          name: 'sidebar.workspaces.session.menu.item',
          id: 'session-color',
          order: 400,
        }, SessionColorRow)
      })
    }

    return {
      name: PACKAGE,
      inject: ['slots', 'theme', 'locale'],
      apply,
    }
  },
})
