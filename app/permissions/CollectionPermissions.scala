package permissions

import com.gu.facia.client.models.ConfigJson
import services.ConfigAgent

case object ConfigurationUnavailable

object CollectionPermissions {
  def fromCache(
      configAgent: ConfigAgent
  ): Either[ConfigurationUnavailable.type, CollectionPermissions] =
    configAgent.get
      .toRight(ConfigurationUnavailable)
      .map(CollectionPermissions(_))
}

case class CollectionPermissions(config: ConfigJson) {
  def getFrontsPermissionsPriorityByCollectionId(
      id: String
  ): Set[PermissionsPriority] = {
    config.fronts.values.collect {
      case front if front.collections.contains(id) =>
        PermissionsPriority.priorityOptionToPermissionPriority(front.priority)
    } match {
      case Nil => Set[PermissionsPriority](EditionsPermission)
      case permissionsFromFronts =>
        permissionsFromFronts
          .collect { case Some(a) => a }
          .toSet[PermissionsPriority]
    }
  }

  def breakingNewsCollectionIds(breakingNewsFront: String): Set[String] =
    config.fronts
      .get(breakingNewsFront)
      .map(_.collections.toSet)
      .getOrElse(Set.empty)
}
