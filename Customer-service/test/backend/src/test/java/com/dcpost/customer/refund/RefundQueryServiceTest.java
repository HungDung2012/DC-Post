package com.dcpost.customer.refund;
import com.dcpost.customer.refund.repository.CustomerRefundReadRepository;
import com.dcpost.customer.refund.service.RefundQueryService;
import java.util.*;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
class RefundQueryServiceTest {
 /** Foreign and missing refund have same not found. */
 @Test void Test_foreignAndMissingRefundHaveSameNotFound_001(){
  var repository=mock(CustomerRefundReadRepository.class); when(repository.detail(42,9)).thenReturn(Optional.empty());
  assertThatThrownBy(()->new RefundQueryService(repository).detail(42,9)).hasMessage("REFUND_NOT_FOUND");
 }
 /** Rejects invalid pagination before query. */
 @Test void Test_rejectsInvalidPaginationBeforeQuery_001(){
  var repository=mock(CustomerRefundReadRepository.class);
  assertThatThrownBy(()->new RefundQueryService(repository).list(42,0,101)).hasMessage("INVALID_REFUND_QUERY");verifyNoInteractions(repository);
 }
 /** Empty history is successful page. */
 @Test void Test_emptyHistoryIsSuccessfulPage_001(){
  var repository=mock(CustomerRefundReadRepository.class);when(repository.list(42,20,0)).thenReturn(List.of());
  var response=new RefundQueryService(repository).list(42,0,20);
  assertThat(response.items()).isEmpty();assertThat(response.totalElements()).isZero();assertThat(response.totalPages()).isZero();
 }
 /** Oversized pages fail before any database access. */
 @Test void Test_pageUpperBound_001(){
  var repository=mock(CustomerRefundReadRepository.class);
  assertThatThrownBy(()->new RefundQueryService(repository).list(42,1_000_001,20)).hasMessage("INVALID_REFUND_QUERY");
  verifyNoInteractions(repository);
 }
 /** Pagination follows the common interface and copies mutable item lists. */
 @Test void Test_sharedPageContract_001(){
  var source=new java.util.ArrayList<com.dcpost.customer.refund.dto.RefundSummary>();
  com.dcpost.customer.common.dto.PageResponse<com.dcpost.customer.refund.dto.RefundSummary> page=
    new com.dcpost.customer.refund.dto.RefundListResponse(source,0,20,0,0);
  source.add(null);
  assertThat(page.items()).isEmpty();
  assertThatThrownBy(()->page.items().add(null)).isInstanceOf(UnsupportedOperationException.class);
 }
 /** Large counts cannot overflow the shared integer totalPages field. */
 @Test void Test_largePageCount_001(){
  var repository=mock(CustomerRefundReadRepository.class);
  when(repository.count(42)).thenReturn(Long.MAX_VALUE);
  when(repository.list(42,1,0)).thenReturn(List.of());
  assertThat(new RefundQueryService(repository).list(42,0,1).totalPages()).isEqualTo(Integer.MAX_VALUE);
 }
}
