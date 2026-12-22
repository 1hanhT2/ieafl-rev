/**
 * Shared Exam Layout Shells ("LEGO Frames").
 *
 * Ensures every exam section—Reading, Listening, Lexico-Grammar, Cloze,
 * Gapped Text, and Multiple Matching—inherits the exact same outer padding,
 * header-to-content gap, split-pane gap, and pane framing.
 */

import { escHtml } from './questionPrimitives';

export interface ExamSheetShellProps {
  ariaLabel: string;
  headerHtml: string;
  bodyHtml: string;
  extraClass?: string;
  readingSplit?: boolean;
}

export function renderExamSheetShell(props: ExamSheetShellProps): string {
  const {
    ariaLabel,
    headerHtml,
    bodyHtml,
    extraClass = '',
    readingSplit = false,
  } = props;
  const splitAttr = readingSplit ? ' data-reading-split' : '';
  const extra = extraClass ? ` ${extraClass}` : '';
  return `<section class="ws-pane ws-tpl-sheet ws-unified-sheet${extra}"${splitAttr} aria-label="${escHtml(ariaLabel)}">
    ${headerHtml}
    ${bodyHtml}
  </section>`;
}

export interface SplitExamLayoutProps {
  passageHtml: string;
  questionsHtml: string;
  passageAriaLabel?: string;
  questionsAriaLabel?: string;
  passageExtraClass?: string;
  questionsExtraClass?: string;
  mobilePane?: 'passage' | 'questions';
  mobileTabsHtml?: string;
  extraClass?: string;
}

export function renderSplitExamLayout(props: SplitExamLayoutProps): string {
  const {
    passageHtml,
    questionsHtml,
    passageAriaLabel = 'Reading passage',
    questionsAriaLabel = 'Reading questions',
    passageExtraClass = '',
    questionsExtraClass = '',
    mobilePane,
    mobileTabsHtml = '',
    extraClass = '',
  } = props;
  const mobileAttr = mobilePane ? ` data-mobile-active="${mobilePane}"` : '';
  const pCls = passageExtraClass ? ` ${passageExtraClass}` : '';
  const qCls = questionsExtraClass ? ` ${questionsExtraClass}` : '';
  const extra = extraClass ? ` ${extraClass}` : '';
  return `${mobileTabsHtml}<div class="ws-reading-split ws-tpl-sheet-flush${extra}"${mobileAttr} style="margin-top:16px;">
    <article class="ws-passage-pane${pCls}" id="ws-passage-body" aria-label="${escHtml(passageAriaLabel)}">
      ${passageHtml}
    </article>
    <div class="ws-questions-pane${qCls}" aria-label="${escHtml(questionsAriaLabel)}">
      ${questionsHtml}
    </div>
  </div>`;
}
