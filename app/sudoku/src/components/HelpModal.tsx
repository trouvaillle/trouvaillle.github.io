import { CircleHelp, Eraser, Hash, Keyboard, Lightbulb, Pencil, Save, Target, Undo2, X } from 'lucide-react';
import { Modal } from './Modal';

interface HelpModalProps {
  onClose: () => void;
}

export function HelpModal({ onClose }: HelpModalProps) {
  return (
    <Modal labelledBy="help-title" onClose={onClose} className="modal-card--help">
      <div className="modal-head">
        <div className="modal-head__icon">
          <CircleHelp size={22} />
        </div>
        <div className="modal-head__text">
          <p className="eyebrow">HOW TO PLAY</p>
          <h2 id="help-title">플레이 가이드</h2>
        </div>
        <button type="button" className="icon-button modal-head__close" onClick={onClose} aria-label="도움말 닫기">
          <X size={18} />
        </button>
      </div>

      <div className="help-body">
        <section className="help-section">
          <h3>
            <Target size={16} />
            목표
          </h3>
          <p>
            모든 행, 열, 3×3 박스에 <strong>1부터 9까지</strong> 한 번씩 채우면 완성! 고정 숫자는 바꿀 수
            없어요.
          </p>
        </section>

        <section className="help-section">
          <h3>
            <Pencil size={16} />
            숫자 · 연필 · 지우개
          </h3>
          <ul className="help-list">
            <li>
              <span className="help-list__icon">
                <Hash size={15} />
              </span>
              <div>
                <strong>숫자 모드</strong>
                <p>
                  하단에서 숫자를 고르면 보드의 같은 숫자가 빛나요. 편집 가능한 칸을 누르면 그 숫자가 들어가고,
                  같은 숫자를 다시 누르면 지워져요. 숫자를 고르지 않으면 칸을 눌러도 바뀌지 않아요.
                  9개를 모두 채운 숫자는 회색으로 바뀌고 선택이 풀려요. 연필 모드에서는 계속 고를 수 있어요.
                </p>
              </div>
            </li>
            <li>
              <span className="help-list__icon">
                <Pencil size={15} />
              </span>
              <div>
                <strong>연필 모드</strong>
                <p>
                  숫자를 고른 뒤 칸을 누르면 3×3 후보 메모가 작게 적혀요. 같은 숫자로 그 칸을 다시 누르면
                  메모가 지워져요.
                </p>
              </div>
            </li>
            <li>
              <span className="help-list__icon">
                <Eraser size={15} />
              </span>
              <div>
                <strong>지우개 모드</strong>
                <p>편집 가능한 칸을 누르면 숫자와 메모를 모두 지워요. 고정 숫자는 지울 수 없어요.</p>
              </div>
            </li>
            <li>
              <span className="help-list__icon">
                <Undo2 size={15} />
              </span>
              <div>
                <strong>되돌리기</strong>
                <p>실수해도 괜찮아요. 되돌리기와 다시 하기로 언제든 되돌릴 수 있어요.</p>
              </div>
            </li>
            <li>
              <span className="help-list__icon">
                <Lightbulb size={15} />
              </span>
              <div>
                <strong>힌트</strong>
                <p>선택한 칸이나 후보가 가장 적은 칸에 정답을 채워요. 힌트 사용 횟수는 따로 세요.</p>
              </div>
            </li>
          </ul>
        </section>

        <section className="help-section help-section--keys">
          <h3>
            <Keyboard size={16} />
            키보드 단축키
          </h3>
          <dl className="shortcut-grid">
            <div>
              <dt>
                <kbd>1</kbd>–<kbd>9</kbd>
              </dt>
              <dd>숫자 선택(다시 누르면 해제)</dd>
            </div>
            <div>
              <dt>
                <kbd>N</kbd>
              </dt>
              <dd>연필 모드</dd>
            </div>
            <div>
              <dt>
                <kbd>E</kbd> / <kbd>Backspace</kbd>
              </dt>
              <dd>지우개 모드</dd>
            </div>
            <div>
              <dt>
                <kbd>H</kbd>
              </dt>
              <dd>힌트</dd>
            </div>
            <div>
              <dt>
                <kbd>P</kbd> / <kbd>Space</kbd>
              </dt>
              <dd>일시정지</dd>
            </div>
            <div>
              <dt>
                <kbd>Ctrl</kbd> + <kbd>Z</kbd>
              </dt>
              <dd>되돌리기</dd>
            </div>
            <div>
              <dt>
                <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Z</kbd>
              </dt>
              <dd>다시 하기</dd>
            </div>
          </dl>
        </section>

        <div className="help-save">
          <Save size={15} />
          <span>진행 상황은 이 브라우저에 자동 저장돼요. 새로고침해도 이어서 즐길 수 있어요.</span>
        </div>
      </div>

      <div className="modal-actions modal-actions--single">
        <button type="button" className="button button--primary" onClick={onClose} data-autofocus>
          준비됐어요
        </button>
      </div>
    </Modal>
  );
}
