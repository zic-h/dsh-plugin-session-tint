/**
 * Host half of dsh-plugin-session-tint.
 *
 * The plugin is a Client-only decoration: the Web page styles the sidebar with
 * its own stylesheet, so nothing runs in the Host process. This module exists
 * because a bundle row loads the package root for its Host half.
 */

export const name = 'dsh-plugin-session-tint'

export function apply() {}
