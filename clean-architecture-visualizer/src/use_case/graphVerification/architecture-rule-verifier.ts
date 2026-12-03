import type { CleanArchInfoAccessInterface } from '../../data_access/cleanArchInfoAccessInterface.js';
import type { UseCaseGraph } from '../../entity/useCaseGraph.js';
import type { CleanNode } from '../../types/cleanNode.js';

/** Verifies that use-case graph edges follow the configured Clean Architecture rules. */
export class ArchitectureRuleVerifier {
  constructor(
    private readonly cleanArchInfoAccess: CleanArchInfoAccessInterface
  ) {}

  /**
   * Marks each graph edge that is not an allowed outgoing neighbour as a violation.
   * @param graphs The use-case graphs to verify.
   */
  async verify(graphs: UseCaseGraph[]): Promise<void> {
    const validNeighbours =
      await this.cleanArchInfoAccess.getValidOutNeighbours();

    for (const graph of graphs) {
      for (const node of Object.keys(validNeighbours) as CleanNode[]) {
        const allowedNeighbours = validNeighbours[node];
        for (const neighbour of graph.getNodeNeighbours(node)) {
          if (!allowedNeighbours.includes(neighbour)) {
            graph.setViolation([node, neighbour]);
          }
        }
      }
    }
  }
}
