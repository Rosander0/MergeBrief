// Registers OSS Onboarding Desk's read-only operations with the browser agent runtime.
// Shares the same underlying service and visible page controller as the manual UI.

import { DeskApp } from "./app.js";
import { analyzeRepository, listSnapshots } from "./engine/snapshots.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.analyzeRepoAction());
    actions.register(SiteActions.getSnapshotListAction());
  }

  static analyzeRepoAction() {
    return {
      name: "analyze_repo",
      description:
        "Inspect a public GitHub repository and return eight factual, sourced pre-PR evidence rows (contrib_guide, sign_off, how_to_test, pr_checklist, starter_issues, merge_time, external_prs, recent_activity) plus extracted PR template checklist items with no score or verdict. Also displays the results in the page table. Set preferSnapshot true to read a bundled saved snapshot without calling GitHub.",
      effect: "read",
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
      execute: SiteActions.analyzeRepo,
    };
  }

  static analyzeRepo(args) {
    const preferSnapshot = Boolean(args.preferSnapshot);
    if (DeskApp.page) {
      return DeskApp.page.analyze(args.repo, { preferSnapshot });
    }
    return analyzeRepository(args.repo, { preferSnapshot });
  }

  static getSnapshotListAction() {
    return {
      name: "get_snapshot_list",
      description:
        "List the bundled saved repository snapshots available offline on OSS Onboarding Desk, the currently displayed repository on the page, and the desk's factual scope and limitations. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {},
      },
      execute: SiteActions.getSnapshotList,
    };
  }

  static getSnapshotList() {
    if (DeskApp.page) {
      return DeskApp.page.getSnapshotList();
    }
    return listSnapshots();
  }
}

export const registerActions = SiteActions.registerActions;
