import { store } from '../../store/PlaygroundStore';
import {
  detach,
  duplicate,
  makeShared,
  remove,
  rename,
  select,
  setField,
  setScope,
} from '../../store/actions';
import { esc } from '../../utils/dom';
import { defaultEffect, findUsages, isRegistryPath, type Registry } from '../../model/entities';
import { canShare } from '../../model/operations';
import { describePath } from '../../model/validation';
import { pathKey } from '../../model/paths';
import type { EditorBinding } from './binding';

const ID_PATTERN = /^[A-Za-z_][\w-]*$/;

function usageList(binding: EditorBinding, registry: Registry, id: string): string {
  const usages = findUsages(binding.state.config, registry, id);
  if (!usages.length) return '<div class="muted">Not used anywhere yet.</div>';
  return `<ul class="usages">${usages
    .map(
      (
        usage,
      ) => `<li><button type="button" class="link" data-act="goto" data-path='${esc(JSON.stringify(usage.path))}'>
        ${esc(describePath(binding.state.config, usage.path))}</button>
        ${usage.field === 'reducedMotionPolicy' ? '<span class="muted">(reduced-motion replacement)</span>' : ''}
        ${usage.field === 'params.effectId' ? '<span class="muted">(waits for it to end)</span>' : ''}</li>`,
    )
    .join('')}</ul>`;
}

/** Signature of what the header shows, so it is rebuilt only when that changes. */
export function headerSignature(binding: EditorBinding): string {
  const { ctx, state } = binding;
  const id = isRegistryPath(ctx.node.path) ? ctx.node.path[1] : ctx.node.refId;
  const registry: Registry = ctx.node.kind === 'effect' ? 'effects' : 'sequences';
  const usages = id
    ? findUsages(state.config, registry, String(id)).map((u) => pathKey(u.path))
    : [];
  return JSON.stringify([
    pathKey(ctx.node.path),
    ctx.scope,
    ctx.node.refId,
    ctx.node.missingRef,
    usages,
    Object.keys(state.config.effects ?? {}),
  ]);
}

export function renderNodeHeader(
  host: HTMLElement,
  binding: EditorBinding,
  noun: 'effect' | 'sequence',
): void {
  const { ctx } = binding;
  const { node } = ctx;
  const registry: Registry = noun === 'effect' ? 'effects' : 'sequences';
  const parts: string[] = [];

  if (isRegistryPath(node.path)) {
    const id = String(node.path[1]);
    parts.push(`
      <div class="field">
        <div class="field-label"><label for="rename">Shared ${noun} id</label></div>
        <input class="pg-input mono" id="rename" value="${esc(id)}" spellcheck="false" aria-describedby="rename-help">
        <div class="help" id="rename-help">Renaming updates every reference.</div>
      </div>
      <div class="muted" style="margin-top: var(--pg-space-2)">Used by</div>
      ${usageList(binding, registry, id)}`);
  } else if (node.missingRef) {
    const ids = Object.keys((binding.state.config[registry] as object | undefined) ?? {});
    parts.push(`<div class="callout error">
        Refers to shared ${noun} “${esc(node.refId)}”, which doesn't exist.
        <div class="row" style="margin-top: var(--pg-space-2)">
          ${ids.length ? `<select class="pg-select" id="relink" aria-label="Use another shared ${noun}"><option value="">Use another…</option>${ids.map((i) => `<option>${esc(i)}</option>`).join('')}</select>` : ''}
          <button type="button" class="pg-button pg-button--small" data-act="create">Create “${esc(node.refId)}”</button>
        </div>
      </div>`);
  } else if (node.isRef && ctx.scope) {
    parts.push(`
      <div class="row" style="justify-content: space-between">
        <span>Uses shared ${noun} <button type="button" class="link" data-act="open-shared">“${esc(node.refId)}”</button></span>
        <span class="muted">${ctx.usages} usage${ctx.usages === 1 ? '' : 's'}</span>
      </div>
      <div class="segmented" role="group" aria-label="What edits change" style="margin-top: var(--pg-space-2)">
        <button type="button" data-scope="shared" aria-pressed="${ctx.scope === 'shared'}">Edit shared definition</button>
        <button type="button" data-scope="local" aria-pressed="${ctx.scope === 'local'}">Override here</button>
      </div>
      <div class="help" style="margin-top: var(--pg-space-1)">${
        ctx.scope === 'shared'
          ? `Changes apply to all ${ctx.usages} usage${ctx.usages === 1 ? '' : 's'}.`
          : `Changes apply only here${ctx.overridden.length ? `. Overridden: ${ctx.overridden.map(esc).join(', ')}` : ''}.`
      }</div>`);
  }

  const actions = [
    node.isRef && !node.missingRef
      ? `<button type="button" class="pg-button pg-button--secondary pg-button--small" data-act="detach" title="Replace the reference with an editable copy">Detach</button>`
      : '',
    canShare(binding.state.config, node.path)
      ? `<button type="button" class="pg-button pg-button--secondary pg-button--small" data-act="share" title="Move to shared ${noun}s so it can be reused">Make shared</button>`
      : '',
    `<button type="button" class="pg-button pg-button--secondary pg-button--small" data-act="duplicate">Duplicate</button>`,
    `<button type="button" class="pg-button pg-button--secondary pg-button--small danger-text" data-act="remove">${isRegistryPath(node.path) ? 'Delete' : 'Remove'}</button>`,
  ];
  parts.push(
    `<div class="row end" style="margin-top: var(--pg-space-2)">${actions.join('')}</div>`,
  );
  host.innerHTML = parts.join('');

  host.onclick = (event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>('button');
    if (!button) return;
    if (button.dataset.scope) {
      store.dispatch(setScope(button.dataset.scope as 'shared' | 'local'));
      return;
    }
    switch (button.dataset.act) {
      case 'goto':
        store.dispatch(select({ path: JSON.parse(button.dataset.path!) }));
        break;
      case 'open-shared':
        store.dispatch(select({ path: [registry, node.refId!] }));
        break;
      case 'detach':
        store.dispatch(detach(node.path));
        break;
      case 'share':
        store.dispatch(makeShared(node.path));
        break;
      case 'duplicate':
        store.dispatch(duplicate(node.path));
        break;
      case 'remove': {
        if (isRegistryPath(node.path)) {
          const usages = findUsages(binding.state.config, registry, String(node.path[1]));
          if (
            usages.length &&
            !confirm(
              `“${node.path[1]}” is used in ${usages.length} place(s). Each will keep an inline copy. Delete it?`,
            )
          )
            return;
        }
        store.dispatch(remove(node.path));
        break;
      }
      case 'create':
        store.dispatch(
          setField(
            [registry, node.refId!],
            noun === 'effect' ? defaultEffect(ctx.trigger?.kinds[0] ?? 'time') : { effects: [] },
          ),
        );
        break;
    }
  };

  const renameInput = host.querySelector<HTMLInputElement>('#rename');
  renameInput?.addEventListener('change', () => {
    const from = String(node.path[1]);
    const to = renameInput.value.trim();
    const taken = to in ((binding.state.config[registry] as object | undefined) ?? {});
    if (!ID_PATTERN.test(to) || (taken && to !== from)) {
      renameInput.setCustomValidity(
        taken ? `“${to}” is already used.` : 'Use letters, digits, - or _, starting with a letter.',
      );
      renameInput.reportValidity();
      return;
    }
    renameInput.setCustomValidity('');
    if (to !== from) store.dispatch(rename(registry, from, to));
  });

  host.querySelector<HTMLSelectElement>('#relink')?.addEventListener('change', (event) => {
    const id = (event.target as HTMLSelectElement).value;
    if (id)
      store.dispatch(setField([...node.path, noun === 'effect' ? 'effectId' : 'sequenceId'], id));
  });
}
