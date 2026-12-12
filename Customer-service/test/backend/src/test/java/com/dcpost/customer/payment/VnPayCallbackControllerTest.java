package com.dcpost.customer.payment;

import com.dcpost.customer.payment.controller.VnPayCallbackController;
import com.dcpost.customer.payment.service.PaymentNotificationService;
import java.net.URI;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.core.env.StandardEnvironment;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

class VnPayCallbackControllerTest {
    private final ApplicationContextRunner context = new ApplicationContextRunner()
            .withInitializer(application -> {
                application.getEnvironment().getPropertySources()
                        .remove(StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME);
                new ConfigDataApplicationContextInitializer().initialize(application);
            })
            .withPropertyValues("WEB_BASE_URL=http://localhost:25173", "CORS_ALLOWED_ORIGINS=http://localhost:25173")
            .withBean(PaymentNotificationService.class, () -> mock(PaymentNotificationService.class))
            .withUserConfiguration(VnPayCallbackController.class);

    /** The default return URL follows the configured frontend port. */
    @Test void Test_returned_001() {
        context.run(application -> {
            assertThat(application).hasNotFailed();
            var response = application.getBean(VnPayCallbackController.class).returned();
            assertThat(response.getHeaders().getLocation())
                    .isEqualTo(URI.create("http://localhost:25173/dashboard/payments/result"));
        });
    }

    /** An explicit result URL outside the allowed origin prevents startup. */
    @Test void Test_returned_002() {
        context.withPropertyValues("VNPAY_RESULT_URL=http://localhost:5174/dashboard/payments/result")
                .run(application -> assertThat(application.getStartupFailure())
                        .hasRootCauseInstanceOf(IllegalArgumentException.class)
                        .hasRootCauseMessage("Payment result URL must use an allowed frontend origin and the fixed result path"));
    }
}
