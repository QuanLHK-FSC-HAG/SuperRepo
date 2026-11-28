/**
 * Test map dòng Sheet <-> bản ghi (không cần gọi Google API).
 *
 * Chạy: `npx vitest run lib/db/sheets-mapping.test.ts`
 * (hoặc `pnpm test` khi Scaffold thêm script test cho repo).
 */
import { describe, expect, test } from 'vitest';
import {
  chatMessageToRow,
  chatToRow,
  documentToRow,
  embeddingToRow,
  padRow,
  parseEmbeddingJson,
  projectToRow,
  rowToChat,
  rowToChatMessage,
  rowToDocument,
  rowToEmbedding,
  rowToProject,
  rowToSetting,
  rowToUser,
  settingToRow,
  userToRow,
} from './sheets';
import type { ChatRecord, UserRecord } from './types';

describe('padRow', () => {
  test('dòng thiếu cột được chèn chuỗi rỗng cho đủ độ dài', () => {
    expect(padRow(['a', 'b'], 4)).toEqual(['a', 'b', '', '']);
  });

  test('ô undefined/null thành chuỗi rỗng, số thành chuỗi', () => {
    expect(padRow([undefined, null, 42], 3)).toEqual(['', '', '42']);
  });
});

describe('rowToUser / userToRow', () => {
  test('round-trip giữ nguyên bản ghi', () => {
    const user: UserRecord = {
      id: 'u1',
      email: 'a@vd.com',
      name: 'An',
      role: 'ADMIN',
      createdAt: '2026-11-27T00:00:00.000Z',
    };
    expect(rowToUser(userToRow(user))).toEqual(user);
  });

  test('dòng thiếu cột vẫn parse được, cột thiếu thành rỗng/undefined', () => {
    const parsed = rowToUser(['u2', 'b@vd.com']);
    expect(parsed?.id).toBe('u2');
    expect(parsed?.email).toBe('b@vd.com');
    expect(parsed?.name).toBe(undefined);
    expect(parsed?.role).toBe('USER');
    expect(parsed?.createdAt).toBe('');
  });

  test('role lạ thì về mặc định USER', () => {
    expect(rowToUser(['u3', 'c@vd.com', '', 'SUPERADMIN', ''])?.role).toBe('USER');
  });

  test('dòng không có id thì bỏ qua (null)', () => {
    expect(rowToUser(['', 'd@vd.com', '', 'USER', ''])).toBe(null);
    expect(rowToUser([])).toBe(null);
  });
});

describe('rowToChat / chatToRow', () => {
  test('round-trip giữ nguyên bản ghi', () => {
    const chat: ChatRecord = {
      id: 'c1',
      userId: 'a@vd.com',
      title: 'Chat thử',
      model: 'google/gemini-2.5-flash',
      createdAt: '2026-11-27T00:00:00.000Z',
      updatedAt: '2026-11-27T01:00:00.000Z',
    };
    expect(rowToChat(chatToRow(chat))).toEqual(chat);
  });

  test('dòng thiếu cột updatedAt vẫn parse được', () => {
    const parsed = rowToChat(['c2', 'a@vd.com', 'Tiêu đề', 'model-x', '2026-11-27']);
    expect(parsed?.updatedAt).toBe('');
    expect(parsed?.title).toBe('Tiêu đề');
  });

  test('dòng không có id thì bỏ qua', () => {
    expect(rowToChat(['', 'a@vd.com', 'T', 'm', '', ''])).toBe(null);
  });
});

describe('rowToChatMessage / chatMessageToRow', () => {
  test('round-trip giữ nguyên bản ghi', () => {
    const msg = {
      id: 'm1',
      chatId: 'c1',
      role: 'user' as const,
      content: 'Xin chào',
      createdAt: '2026-11-27T00:00:00.000Z',
    };
    expect(rowToChatMessage(chatMessageToRow(msg))).toEqual(msg);
  });

  test('role không hợp lệ thì bỏ dòng (null), không đoán bừa', () => {
    expect(rowToChatMessage(['m2', 'c1', 'human', 'nội dung', '2026-11-27'])).toBe(null);
  });

  test('dòng thiếu cột content vẫn parse được', () => {
    const parsed = rowToChatMessage(['m3', 'c1', 'assistant']);
    expect(parsed?.content).toBe('');
    expect(parsed?.role).toBe('assistant');
  });
});

describe('rowToProject / rowToDocument', () => {
  test('project round-trip, description thiếu thành undefined', () => {
    const parsed = rowToProject(
      projectToRow({
        id: 'p1',
        userId: 'a@vd.com',
        name: 'Dự án A',
        createdAt: '2026-11-27',
        updatedAt: '2026-11-27',
      }),
    );
    expect(parsed?.description).toBe(undefined);
    expect(parsed?.name).toBe('Dự án A');
  });

  test('document round-trip', () => {
    const doc = {
      id: 'd1',
      userId: 'a@vd.com',
      title: 'Tài liệu 1',
      source: 'drive:abc123',
      createdAt: '2026-11-27',
    };
    expect(rowToDocument(documentToRow(doc))).toEqual(doc);
  });

  test('dòng thiếu id thì bỏ qua', () => {
    expect(rowToProject(['', 'a@vd.com', 'X', '', '', ''])).toBe(null);
    expect(rowToDocument(['', 'a@vd.com', 'X', '', ''])).toBe(null);
  });
});

describe('rowToEmbedding / parseEmbeddingJson', () => {
  test('round-trip giữ nguyên chuỗi embedding JSON', () => {
    const rec = {
      id: 'e1',
      documentId: 'd1',
      chunkText: 'đoạn văn',
      embeddingJson: '[0.1, -0.2, 0.3]',
      createdAt: '2026-11-27',
    };
    expect(rowToEmbedding(embeddingToRow(rec))).toEqual(rec);
  });

  test('parseEmbeddingJson: JSON đúng trả mảng số', () => {
    expect(parseEmbeddingJson('[1, 2.5, -3]')).toEqual([1, 2.5, -3]);
  });

  test('parseEmbeddingJson: JSON hỏng, không phải mảng số thì trả null', () => {
    expect(parseEmbeddingJson('không phải json')).toBe(null);
    expect(parseEmbeddingJson('{"a": 1}')).toBe(null);
    expect(parseEmbeddingJson('[1, "x", 3]')).toBe(null);
    expect(parseEmbeddingJson('')).toBe(null);
  });
});

describe('rowToSetting / settingToRow', () => {
  test('round-trip giữ userId/key/value', () => {
    const parsed = rowToSetting(settingToRow({ userId: 'a@vd.com', key: 'theme', value: 'dark' }));
    expect(parsed?.userId).toBe('a@vd.com');
    expect(parsed?.key).toBe('theme');
    expect(parsed?.value).toBe('dark');
  });

  test('thiếu userId hoặc key thì bỏ dòng', () => {
    expect(rowToSetting(['', 'theme', 'dark', ''])).toBe(null);
    expect(rowToSetting(['a@vd.com', '', 'dark', ''])).toBe(null);
  });
});
