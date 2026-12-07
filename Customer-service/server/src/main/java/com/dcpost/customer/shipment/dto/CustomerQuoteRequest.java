package com.dcpost.customer.shipment.dto;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
public record CustomerQuoteRequest(@NotBlank @Size(max=500) String originAddress,
 @NotBlank @Size(max=500) String destinationAddress,@NotNull @Valid CreateShipmentRequest.Parcel parcel){
 public CustomerQuoteRequest {originAddress=originAddress==null?null:originAddress.strip();destinationAddress=destinationAddress==null?null:destinationAddress.strip();}
 @Override public String toString(){return "CustomerQuoteRequest[redacted]";}
}
