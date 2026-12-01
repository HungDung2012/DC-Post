export function Pagination({
  page,
  totalPages,
  totalElements,
  onChange,
}: {
  page: number;
  totalPages: number;
  totalElements: number;
  onChange: (page: number) => void;
}) {
  return (
    <nav className="pagination" aria-label="Phân trang">
      <span>
        {totalElements.toLocaleString("vi-VN")} kết quả · Trang {page + 1}/
        {Math.max(1, totalPages)}
      </span>
      <div>
        <button onClick={() => onChange(page - 1)} disabled={page === 0}>
          Trước
        </button>
        <button
          onClick={() => onChange(page + 1)}
          disabled={page + 1 >= totalPages}
        >
          Sau
        </button>
      </div>
    </nav>
  );
}
