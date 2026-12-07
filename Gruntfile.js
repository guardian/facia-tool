'use strict';
/* global module: false, process: false */
module.exports = function (grunt) {

    require('time-grunt')(grunt);

    var options = {
        singleRun:       grunt.option('single-run') !== false,
        color: grunt.option('color') !== false
    };

    // Each file in grunt-configs/ exports a function returning the config for the task of the same name
    var configPath = require('path').join(process.cwd(), 'grunt-configs');
    var config = {};
    require('fs').readdirSync(configPath).forEach(function (file) {
        config[file.replace(/\.js$/, '')] = require(require('path').join(configPath, file))(grunt, options);
    });
    grunt.initConfig(config);

    require('jit-grunt')(grunt, { cacheBust: 'grunt-cache-bust' });

    // Default task
    grunt.registerTask('default', function () {
        grunt.task.run(['validate', 'test']);
    });

    /**
     * Validate tasks
     */
    grunt.registerTask('validate', ['eslint']);

    /**
     * Test tasks
     */
    grunt.registerTask('test', function () {
        if (options.singleRun === false) {
            grunt.config.set('karma.options.singleRun', false);
            grunt.config.set('karma.options.autoWatch', true);
        }

        grunt.task.run('karma');
    });

    /**
     * Compile tasks
     */
    grunt.registerTask('bundle', function () {
        grunt.task.run(['clean', 'shell:collections', 'shell:config', 'replace', 'cacheBust']);
    });
};
