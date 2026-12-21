package io.github.lvpgit.blog;

import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import org.junit.jupiter.api.Test;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static com.tngtech.archunit.library.dependencies.SlicesRuleDefinition.slices;

class ModuleArchitectureTest {
    @Test
    void businessModulesHaveNoCyclesOrSharedMappers() {
        var code = new ClassFileImporter().withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
                .importPackagesOf(BlogApplication.class);
        var root = BlogApplication.class.getPackageName();

        slices().matching(root + ".module.(*)..").should().beFreeOfCycles().check(code);
        noClasses().that().resideInAPackage(root + ".common..")
                .should().dependOnClassesThat().resideInAPackage(root + ".module..").check(code);
        noClasses().that().resideInAPackage(root + ".module..")
                .should().dependOnClassesThat().resideInAPackage(root + ".bootstrap..").check(code);

        // 启动时统一导入示例，其余代码只能通过本模块的服务访问 Mapper。
        for (var module : code.getPackage(root + ".module").getSubpackages()) {
            var name = module.getName();
            classes().that().resideInAPackage(name + ".mapper..")
                    .should().onlyHaveDependentClassesThat().resideInAnyPackage(
                            name + ".mapper..", name + ".service..", root + ".bootstrap..")
                    .check(code);
        }
    }
}
