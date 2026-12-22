```html Web
<interact-element data-interact-key="hero">
  <div class="card">…</div>
</interact-element>
```

```tsx React
<Interaction interactKey="hero">
  <div className="card">…</div>
</Interaction>
```

```js Vanilla JS
import { Interact } from '@wix/interact';
Interact.create(config);   // binds every key in the config
```

```ts
{
  key: 'my-element',
  trigger: 'viewEnter',
  effects: [{ effectId: 'fade-in' }],   // one trigger, many effects
  duration: 1200,
}
```
