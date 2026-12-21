import { BaseComponent } from '../base/BaseComponent';
import type { Action, PlaygroundState } from '../../types';
import { getComponent, matchesKey } from '../../library';
import {
  addInteraction,
  removeInteraction,
  selectEffect,
  selectInteraction,
} from '../../store/actions';

const TRIGGER_LABELS: Record<string, string> = {
  hover: 'Hover',
  click: 'Click',
  viewEnter: 'View Enter',
  viewProgress: 'Scroll',
  pointerMove: 'Pointer',
  activate: 'Activate',
  interest: 'Interest',
  animationEnd: 'Anim End',
};

export class PgInteractionList extends BaseComponent {
  protected get componentStyles(): string {
    return /* css */ `
      :host {
        display: block;
      }

      .list {
        display: flex;
        flex-direction: column;
      }

      .item {
        display: flex;
        align-items: center;
        gap: var(--pg-space-2);
        padding: var(--pg-space-2) var(--pg-panel-padding);
        cursor: pointer;
        transition: background var(--pg-transition-fast);
        border-bottom: var(--pg-border-width) solid var(--pg-color-border);
      }

      .item:hover {
        background: var(--pg-color-bg-hover);
      }

      .item:has([aria-pressed="true"]), .child[aria-pressed="true"] {
        background: var(--pg-color-accent-muted);
      }
      .source, .child {
        display: flex;
        align-items: center;
        gap: 8px;
        flex: 1;
        min-width: 0;
        font: inherit;
        text-align: left;
        background: none;
        border: 0;
        color: inherit;
        cursor: pointer;
        min-height: 32px;
      }
      .child { padding: 8px 16px 8px 32px; overflow-wrap: anywhere; }
      .child:hover { background: var(--pg-color-bg-hover); }

      .badge {
        font-size: var(--pg-font-size-xs);
        font-weight: var(--pg-font-weight-bold);
        padding: 1px 6px;
        border-radius: var(--pg-radius-sm);
        background: var(--pg-color-bg-tertiary);
        color: var(--pg-color-accent);
        white-space: nowrap;
      }

      .key {
        flex: 1;
        font-size: var(--pg-font-size-sm);
        color: var(--pg-color-text-secondary);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .key.empty {
        font-style: italic;
        color: var(--pg-color-text-muted);
      }

      .delete-btn {
        background: none;
        border: none;
        color: var(--pg-color-text-muted);
        font-size: var(--pg-font-size-sm);
        padding: 2px 4px;
        border-radius: var(--pg-radius-sm);
        cursor: pointer;
        line-height: 1;
        transition: color var(--pg-transition-fast);
      }

      .delete-btn:hover {
        color: var(--pg-color-danger);
      }

      .add-btn {
        margin: var(--pg-space-2) var(--pg-panel-padding);
      }

      .empty-msg {
        padding: var(--pg-space-4) var(--pg-panel-padding);
        color: var(--pg-color-text-muted);
        font-size: var(--pg-font-size-sm);
        text-align: center;
      }
    `;
  }

  protected onStateChange(state: PlaygroundState, action: Action): void {
    if (action.type !== 'UPDATE_EFFECT' && action.type !== 'SET_BOTTOM_PANEL') this.render(state);
  }

  protected render(state: PlaygroundState): void {
    const focused = this.shadowRoot!.activeElement?.id;
    const keys = getComponent(state.activeComponentId)?.keys ?? [];
    const { interactions } = state.config;
    const selected = state.selectedInteractionIndex;

    const items = interactions
      .map((interaction, i) => {
        const triggerLabel = TRIGGER_LABELS[interaction.trigger] || 'Trigger';
        const keyClass = interaction.key ? 'key' : 'key empty';
        return `
        <div class="item">
          <button class="source" id="source-${i}" aria-pressed="${i === selected && !state.selectedEffectId}" data-index="${i}">
          <span class="badge">${triggerLabel}</span>
          <span class="${keyClass}"></span>
          </button>
          <button class="delete-btn" aria-label="Delete interaction ${i + 1}" data-delete="${i}">&times;</button>
        </div>
        ${(interaction.effects ?? [])
          .map((ref, j) =>
            ref.effectId
              ? `<button class="child" id="target-${i}-${j}" aria-pressed="${i === selected && state.selectedEffectId === ref.effectId}"></button>`
              : '',
          )
          .join('')}
      `;
      })
      .join('');

    this.shadowRoot!.innerHTML = `
      <div class="list">
        ${items || '<div class="empty-msg">No interactions yet</div>'}
      </div>
      <button class="pg-button pg-button--small pg-button--secondary add-btn">+ Add Interaction</button>
    `;

    this.shadowRoot!.querySelector('.add-btn')!.addEventListener('click', () => {
      this.store.dispatch(addInteraction());
    });

    interactions.forEach((interaction, i) => {
      const source = this.shadowRoot!.getElementById(`source-${i}`)!;
      source.querySelector('.key')!.textContent =
        keys.find((k) => matchesKey(k, interaction))?.label ?? (interaction.key || 'no key');
      source.onclick = () => this.store.dispatch(selectInteraction(i));
      interaction.effects?.forEach((ref, j) => {
        const id = ref.effectId;
        if (!id) return;
        const button = this.shadowRoot!.getElementById(`target-${i}-${j}`)!;
        const label =
          keys.find((k) => matchesKey(k, ref))?.label ?? ref.selector ?? ref.key ?? 'Source';
        button.textContent = `↳ ${label} · ${id}`;
        button.onclick = () => {
          if (i !== selected) this.store.dispatch(selectInteraction(i));
          this.store.dispatch(selectEffect(id));
        };
      });
    });
    if (focused) this.shadowRoot!.getElementById(focused)?.focus({ preventScroll: true });

    this.shadowRoot!.querySelectorAll('.delete-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const index = parseInt((btn as HTMLElement).dataset.delete!, 10);
        this.store.dispatch(removeInteraction(index));
      });
    });
  }
}

customElements.define('pg-interaction-list', PgInteractionList);
