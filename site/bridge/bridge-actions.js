// Shares OSS Onboarding Desk's two read-only actions with any calling agent website.
// Both reads return only public GitHub repository facts and bundled public snapshots.

import { analyzeRepository, listSnapshots } from "../engine/snapshots.js";

class BridgeActions {
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register(BridgeActions.analyzeRepoAction());
    actions.register(BridgeActions.getSnapshotListAction());
  }

  static analyzeRepoAction() {
    return {
      name: "analyze_repo",
      description:
        "Inspect a public GitHub repository and return eight factual, sourced pre-PR evidence rows (contrib_guide, sign_off, how_to_test, pr_checklist, starter_issues, merge_time, external_prs, recent_activity) plus extracted PR template checklist items with no score or verdict. Changes nothing. Set preferSnapshot true to read a bundled saved snapshot without calling GitHub.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["repo"],
        properties: {
          repo: {
            type: "string",
            description: "Public GitHub repository URL or owner/repo slug, e.g. apache/commons-lang.",
          },
          preferSnapshot: {
            type: "boolean",
            description: "Optional. Set true to read the bundled saved snapshot without live GitHub requests.",
          },
        },
      },
      execute: BridgeActions.analyzeRepo,
    };
  }

  static analyzeRepo(args) {
    return analyzeRepository(args.repo, { preferSnapshot: Boolean(args.preferSnapshot), storage: null });
  }

  static getSnapshotListAction() {
    return {
      name: "get_snapshot_list",
      description:
        "List the bundled saved repository snapshots available offline on OSS Onboarding Desk, along with the desk's factual scope and limitations. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {},
      },
      execute: BridgeActions.getSnapshotList,
    };
  }

  static getSnapshotList() {
    return listSnapshots();
  }
}

export const registerActions = BridgeActions.registerActions;
