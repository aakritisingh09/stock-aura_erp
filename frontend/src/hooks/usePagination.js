import { useMemo, useState } from "react";

export default function usePagination(data, initialPageSize = 10) {
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);

  const totalPages = Math.max(1, Math.ceil(data.length / pageSize));

  const paginatedData = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return data.slice(start, start + pageSize);
  }, [data, currentPage, pageSize]);

  function changePage(page) {
    setCurrentPage(Math.min(Math.max(1, page), totalPages));
  }

  function changePageSize(size) {
    setPageSize(Number(size));
    setCurrentPage(1);
  }

  return {
    currentPage,
    pageSize,
    totalPages,
    paginatedData,
    changePage,
    changePageSize,
    setCurrentPage,
  };
}
