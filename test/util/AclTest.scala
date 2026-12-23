package util

import org.scalatest.{FreeSpec, Matchers}
import permissions.{
  CommercialPermission,
  EditorialPermission,
  EditionsPermission,
  EmailPermission,
  TrainingPermission
}

class AclTest extends FreeSpec with Matchers {

  "Grant access according to collection priorities" - {

    "Allow access to commercial fronts if commercial permissions" in {

      PermissionsChecker.check(
        hasCommercialPermissions = AccessGranted,
        hasEditorialPermissions = AccessDenied,
        hasTrainingPermissions = AccessDenied,
        hasEmailPermissions = AccessDenied,
        Set(CommercialPermission)
      ) should be(AccessGranted)
    }

    "Allow access to editorial fronts if editorial permissions" in {

      PermissionsChecker.check(
        hasCommercialPermissions = AccessDenied,
        hasEditorialPermissions = AccessGranted,
        hasTrainingPermissions = AccessDenied,
        hasEmailPermissions = AccessDenied,
        Set(EditorialPermission)
      ) should be(AccessGranted)
    }

    "Allow access to email fronts if editorial permissions" in {
      PermissionsChecker.check(
        hasCommercialPermissions = AccessDenied,
        hasEditorialPermissions = AccessGranted,
        hasTrainingPermissions = AccessDenied,
        hasEmailPermissions = AccessDenied,
        Set(EmailPermission)
      ) should be(AccessGranted)
    }

    "Allow access to email fronts if email permissions" in {
      PermissionsChecker.check(
        hasCommercialPermissions = AccessDenied,
        hasEditorialPermissions = AccessGranted,
        hasTrainingPermissions = AccessDenied,
        hasEmailPermissions = AccessGranted,
        Set(EmailPermission)
      ) should be(AccessGranted)
    }

    "Allow access to training fronts if training permissions" in {

      PermissionsChecker.check(
        hasCommercialPermissions = AccessDenied,
        hasEditorialPermissions = AccessDenied,
        hasTrainingPermissions = AccessGranted,
        hasEmailPermissions = AccessDenied,
        Set(TrainingPermission)
      ) should be(AccessGranted)
    }

    "Deny training-only access to fronts shared between training and editorial" in {

      PermissionsChecker.check(
        hasCommercialPermissions = AccessDenied,
        hasEditorialPermissions = AccessDenied,
        hasTrainingPermissions = AccessGranted,
        hasEmailPermissions = AccessDenied,
        Set(TrainingPermission, EditorialPermission)
      ) should be(AccessDenied)
    }

    "Allow editorial access to fronts shared between training and editorial" in {
      PermissionsChecker.check(
        hasCommercialPermissions = AccessDenied,
        hasEditorialPermissions = AccessGranted,
        hasTrainingPermissions = AccessDenied,
        hasEmailPermissions = AccessDenied,
        Set(TrainingPermission, EditorialPermission)
      ) should be(AccessGranted)
    }

    "Deny training-only access to fronts shared with another restricted priority" in {
      Seq(CommercialPermission, EmailPermission, EditionsPermission).foreach {
        priority =>
          withClue(s"Shared with $priority: ") {
            PermissionsChecker.check(
              hasCommercialPermissions = AccessDenied,
              hasEditorialPermissions = AccessDenied,
              hasTrainingPermissions = AccessGranted,
              hasEmailPermissions = AccessDenied,
              Set(TrainingPermission, priority)
            ) should be(AccessDenied)
          }
      }
    }

    "Allow commercial access to fronts shared between training and commercial" in {
      PermissionsChecker.check(
        hasCommercialPermissions = AccessGranted,
        hasEditorialPermissions = AccessDenied,
        hasTrainingPermissions = AccessDenied,
        hasEmailPermissions = AccessDenied,
        Set(TrainingPermission, CommercialPermission)
      ) should be(AccessGranted)
    }

    "Preserve editorial or commercial access when training is also present" in {
      Seq(
        (AccessGranted, AccessDenied),
        (AccessDenied, AccessGranted)
      ).foreach { case (commercial, editorial) =>
        PermissionsChecker.check(
          hasCommercialPermissions = commercial,
          hasEditorialPermissions = editorial,
          hasTrainingPermissions = AccessDenied,
          hasEmailPermissions = AccessDenied,
          Set(TrainingPermission, EditorialPermission, CommercialPermission)
        ) should be(AccessGranted)
      }
    }

    "Allow access to fronts shared between editorial and commercial if commercial permissions " in {

      PermissionsChecker.check(
        hasCommercialPermissions = AccessGranted,
        hasEditorialPermissions = AccessDenied,
        hasTrainingPermissions = AccessDenied,
        hasEmailPermissions = AccessDenied,
        Set(EditorialPermission, CommercialPermission)
      ) should be(AccessGranted)
    }

    "Allow access to fronts shared between editorial and commercial if editorial permissions " in {

      PermissionsChecker.check(
        hasCommercialPermissions = AccessDenied,
        hasEditorialPermissions = AccessGranted,
        hasTrainingPermissions = AccessDenied,
        hasEmailPermissions = AccessDenied,
        Set(EditorialPermission, CommercialPermission)
      ) should be(AccessGranted)
    }

    "Do not allow access if not access to any of the priorities " in {

      PermissionsChecker.check(
        hasCommercialPermissions = AccessDenied,
        hasEditorialPermissions = AccessDenied,
        hasTrainingPermissions = AccessGranted,
        hasEmailPermissions = AccessDenied,
        Set(EditorialPermission, CommercialPermission)
      ) should be(AccessDenied)

    }

  }
}
