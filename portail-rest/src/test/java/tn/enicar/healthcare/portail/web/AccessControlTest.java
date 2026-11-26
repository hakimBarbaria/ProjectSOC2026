package tn.enicar.healthcare.portail.web;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import tn.enicar.healthcare.portail.service.ForbiddenException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class AccessControlTest {

    private static AccessControl access(String roles, String patientId) {
        MockHttpServletRequest req = new MockHttpServletRequest();
        if (roles != null) req.addHeader(AccessControl.ROLES, roles);
        if (patientId != null) req.addHeader(AccessControl.PATIENT_ID, patientId);
        return new AccessControl(req);
    }

    @Test
    void patientReachesOnlyOwnRecord() {
        AccessControl a = access("PATIENT", "P001");
        assertThatCode(() -> a.requirePatient("P001")).doesNotThrowAnyException();
        assertThatCode(() -> a.requirePatient("p001")).doesNotThrowAnyException();
        assertThatThrownBy(() -> a.requirePatient("P002")).isInstanceOf(ForbiddenException.class);
        assertThatThrownBy(a::requireStaff).isInstanceOf(ForbiddenException.class);
        assertThat(a.isStaff()).isFalse();
    }

    @Test
    void patientListsAreForcedToOwnRecord() {
        AccessControl a = access("PATIENT", "P001");
        assertThat(a.restrictToOwnPatient(null)).isEqualTo("P001");
        assertThat(a.restrictToOwnPatient("P001")).isEqualTo("P001");
        assertThatThrownBy(() -> a.restrictToOwnPatient("P003")).isInstanceOf(ForbiddenException.class);
    }

    @Test
    void accountWithoutPatientIdGetsNothing() {
        AccessControl a = access("PATIENT", null);
        assertThatThrownBy(() -> a.requirePatient("P001")).isInstanceOf(ForbiddenException.class);
        assertThatThrownBy(() -> a.restrictToOwnPatient(null)).isInstanceOf(ForbiddenException.class);
    }

    @Test
    void anonymousCallThroughGatewayIsDenied() {
        // the gateway always sends X-Auth-Roles, empty for anonymous calls
        AccessControl a = access("", null);
        assertThat(a.isStaff()).isFalse();
        assertThatThrownBy(() -> a.requirePatient("P001")).isInstanceOf(ForbiddenException.class);
    }

    @Test
    void staffAndInternalCallsSeeEverything() {
        for (AccessControl a : new AccessControl[]{access("MEDECIN", null), access("ADMIN,PATIENT", null), access(null, null)}) {
            assertThat(a.isStaff()).isTrue();
            assertThatCode(() -> a.requirePatient("P002")).doesNotThrowAnyException();
            assertThat(a.restrictToOwnPatient("P004")).isEqualTo("P004");
            assertThat(a.restrictToOwnPatient(null)).isNull();
        }
    }
}
