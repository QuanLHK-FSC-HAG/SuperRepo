/**
 * components/coding/CodingWorkspace.tsx — Điều phối toàn bộ giao diện Coding.
 *
 * Luồng:
 *  1. Chọn repo (RepoPicker) → tải cây thư mục qua /api/coding/github.
 *  2. Chọn file trong cây → tải nội dung file → xem trong FileViewer.
 *  3. "Phân tích bằng AI" → POST /api/coding/analyze → hiển thị phân tích
 *     + (nếu có) bản sửa đề xuất kèm DiffView.
 *  4. Mục OpenCode agent + mục quản lý dự án Vibe Coding ở dưới.
 */
"use client";

import { useCallback, useState } from "react";
import { Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DiffView } from "./DiffView";
import { FileTree } from "./FileTree";
import { FileViewer } from "./FileViewer";
import { OpencodePanel } from "./OpencodePanel";
import { RepoPicker } from "./RepoPicker";
import { VibeProjects, type CreateProjectResult } from "./VibeProjects";
import type { GitHubTreeItem, ProjectRecord, SelectedRepo } from "./types";

export function CodingWorkspace({
  initialProjects,
  onCreateProject,
}: {
  initialProjects: ProjectRecord[] | null;
  onCreateProject: (name: string, description?: string) => Promise<CreateProjectResult>;
}) {
  const [repo, setRepo] = useState<SelectedRepo>({ owner: "", repo: "" });
  const [tree, setTree] = useState<GitHubTreeItem[]>([]);
  const [treeError, setTreeError] = useState<string | null>(null);
  const [treeLoading, setTreeLoading] = useState(false);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [fileContent, setFileContent] = useState<string | null>(null);
  const [fileLoading, setFileLoading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [question, setQuestion] = useState("");
  const [suggestFix, setSuggestFix] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<string | null>(null);
  const [suggestedCode, setSuggestedCode] = useState<string | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const loadTree = useCallback(async (selected: SelectedRepo) => {
    setRepo(selected);
    setSelectedPath(null);
    setFileContent(null);
    setAnalysis(null);
    setSuggestedCode(null);
    setAnalysisError(null);
    setTreeLoading(true);
    setTreeError(null);
    try {
      const res = await fetch(
        `/api/coding/github?action=tree&owner=${encodeURIComponent(selected.owner)}&repo=${encodeURIComponent(selected.repo)}`,
      );
      const data: unknown = await res.json();
      const obj = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
      if (!res.ok) {
        throw new Error(typeof obj.error === "string" ? obj.error : "Không tải được cây thư mục.");
      }
      setTree(Array.isArray(obj.tree) ? (obj.tree as GitHubTreeItem[]) : []);
    } catch (err) {
      setTree([]);
      setTreeError(err instanceof Error ? err.message : "Không tải được cây thư mục.");
    } finally {
      setTreeLoading(false);
    }
  }, []);

  async function loadFile(path: string) {
    setSelectedPath(path);
    setAnalysis(null);
    setSuggestedCode(null);
    setAnalysisError(null);
    setFileLoading(true);
    setFileError(null);
    try {
      const res = await fetch(
        `/api/coding/github?action=file&owner=${encodeURIComponent(repo.owner)}&repo=${encodeURIComponent(repo.repo)}&path=${encodeURIComponent(path)}`,
      );
      const data: unknown = await res.json();
      const obj = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
      if (!res.ok) {
        throw new Error(typeof obj.error === "string" ? obj.error : "Không tải được file.");
      }
      const file = obj.file as { content?: unknown } | undefined;
      if (!file || typeof file.content !== "string") {
        throw new Error("GitHub không trả về nội dung file.");
      }
      setFileContent(file.content);
    } catch (err) {
      setFileContent(null);
      setFileError(err instanceof Error ? err.message : "Không tải được file.");
    } finally {
      setFileLoading(false);
    }
  }

  async function analyzeFile() {
    if (!selectedPath || fileContent === null) return;
    setAnalyzing(true);
    setAnalysisError(null);
    setAnalysis(null);
    setSuggestedCode(null);
    try {
      const res = await fetch("/api/coding/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          owner: repo.owner,
          repo: repo.repo,
          path: selectedPath,
          question: question.trim() || undefined,
          suggestFix,
        }),
      });
      const data: unknown = await res.json();
      const obj = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
      if (!res.ok) {
        throw new Error(typeof obj.error === "string" ? obj.error : "Phân tích thất bại.");
      }
      setAnalysis(typeof obj.analysis === "string" ? obj.analysis : "");
      setSuggestedCode(
        typeof obj.suggestedCode === "string" ? obj.suggestedCode : null,
      );
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : "Phân tích thất bại.");
    } finally {
      setAnalyzing(false);
    }
  }

  const repoOpen = repo.owner !== "" && repo.repo !== "";

  return (
    <div className="space-y-6">
      {/* Chọn repo */}
      <Card>
        <CardHeader>
          <CardTitle>Kho mã GitHub</CardTitle>
          <CardDescription>
            Chỉ đọc repo — xem cây thư mục, xem file, phân tích bằng AI. Không commit,
            không sửa file trên GitHub. Repo public xem được ngay; repo riêng cần
            GITHUB_TOKEN trên server.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <RepoPicker initial={repo} onSelect={(selected) => void loadTree(selected)} />
        </CardContent>
      </Card>

      {/* Cây thư mục + xem file */}
      {repoOpen && (
        <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {repo.owner}/{repo.repo}
              </CardTitle>
              <CardDescription>
                {treeLoading
                  ? "Đang tải cây thư mục…"
                  : `${tree.length.toLocaleString("vi-VN")} mục`}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {treeError ? (
                <p className="text-sm text-destructive">{treeError}</p>
              ) : (
                <FileTree
                  items={tree}
                  selectedPath={selectedPath}
                  onSelectFile={(path) => void loadFile(path)}
                />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {selectedPath ?? "Chưa chọn file"}
              </CardTitle>
              <CardDescription>
                {selectedPath
                  ? "Bấm “Phân tích bằng AI” để xem giải thích, lỗi tiềm ẩn và gợi ý cải thiện bằng tiếng Việt."
                  : "Chọn một file trong cây thư mục bên trái để xem nội dung."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {fileLoading && <p className="text-sm text-muted-foreground">Đang tải file…</p>}
              {fileError && <p className="text-sm text-destructive">{fileError}</p>}
              {fileContent !== null && selectedPath && (
                <FileViewer path={selectedPath} content={fileContent} />
              )}

              {selectedPath && fileContent !== null && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="coding-question">Câu hỏi cho AI (tùy chọn)</Label>
                    <Textarea
                      id="coding-question"
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                      placeholder="vd: Hàm này có xử lý đúng trường hợp danh sách rỗng không?"
                      rows={2}
                    />
                  </div>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={suggestFix}
                      onChange={(e) => setSuggestFix(e.target.checked)}
                      className="h-4 w-4"
                    />
                    Đề xuất bản sửa (hiển thị dạng diff để đối chiếu)
                  </label>
                  <Button onClick={() => void analyzeFile()} disabled={analyzing}>
                    <Sparkles className="h-4 w-4" />
                    {analyzing ? "Đang phân tích…" : "Phân tích bằng AI"}
                  </Button>
                  {analysisError && <p className="text-sm text-destructive">{analysisError}</p>}
                  {analysis && (
                    <div className="space-y-3">
                      <div className="whitespace-pre-wrap rounded-md border bg-muted/30 p-3 text-sm">
                        {analysis}
                      </div>
                      {suggestedCode !== null && (
                        <DiffView oldText={fileContent} newText={suggestedCode} />
                      )}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* OpenCode agent */}
      <Card>
        <CardHeader>
          <CardTitle>OpenCode agent — chạy code thật</CardTitle>
          <CardDescription>
            Agent build/plan chạy trên server OpenCode ngoài (máy của bạn hoặc
            sandbox riêng). Không chạy trên Vercel.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <OpencodePanel />
        </CardContent>
      </Card>

      {/* Dự án Vibe Coding */}
      <Card>
        <CardHeader>
          <CardTitle>Dự án Vibe Coding</CardTitle>
          <CardDescription>
            Quản lý dự án lập trình bằng AI. Có database thì lưu vào Google Sheets,
            chưa có thì lưu tạm trên trình duyệt này.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <VibeProjects initialProjects={initialProjects} onCreate={onCreateProject} />
        </CardContent>
      </Card>
    </div>
  );
}
