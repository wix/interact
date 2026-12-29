import type { GraphNode, InputValue } from '../../types';
import type { LibraryOp, PortSpec, SubGraph } from '../types';

export const TAU = Math.PI * 2;

export class GraphBuilder {
  readonly nodes: GraphNode[] = [];
  private count = 0;

  add(op: string, inputs: Record<string, InputValue> = {}): string {
    const id = `n${++this.count}`;
    this.nodes.push({ id, op, in: inputs });
    return `@${id}`;
  }

  done(output: InputValue): SubGraph {
    return { nodes: this.nodes, output };
  }

  rotate(point: InputValue, angle: InputValue): string {
    const c = this.add('cos', { x: angle });
    const s = this.add('sin', { x: angle });
    const x = this.add('sub', {
      a: this.add('mul', { a: c, b: `${point}.x` }),
      b: this.add('mul', { a: s, b: `${point}.y` }),
    });
    const y = this.add('add', {
      a: this.add('mul', { a: s, b: `${point}.x` }),
      b: this.add('mul', { a: c, b: `${point}.y` }),
    });
    return this.add('vec2', { x, y });
  }

  centered(uv: InputValue, center: InputValue): { aspect: string; offset: string } {
    const aspect = this.add('aspect');
    const offset = this.add('mul', { a: this.add('sub', { a: uv, b: center }), b: aspect });
    return { aspect, offset };
  }

  uncentered(offset: InputValue, center: InputValue, aspect: InputValue): string {
    return this.add('add', { a: center, b: this.add('div', { a: offset, b: aspect }) });
  }

  withAlpha(rgb: InputValue, color: InputValue): string {
    return this.add('vec4', { x: rgb, y: `${color}.a` });
  }
}

export const library = (
  name: string,
  doc: string,
  inputs: PortSpec[],
  result: LibraryOp['result'],
  graph: (b: GraphBuilder, consts: Record<string, string | number | number[]>) => InputValue,
): LibraryOp => ({
  kind: 'library',
  name,
  category: name.split('/')[0],
  doc,
  inputs,
  result,
  graph: (consts) => {
    const b = new GraphBuilder();
    return b.done(graph(b, consts));
  },
});

export const port = (
  name: string,
  type: PortSpec['type'],
  extra: Partial<PortSpec> = {},
): PortSpec => ({
  name,
  type,
  ...extra,
});
