class ApiResponse {
    /**
        * Send a standard success response
   */
    static success(res, data = null, message = 'Success', statusCode = 200) {
        return res.status(statusCode).json({
            success: true,
            message,
            data,
        });
    }

    /**
        * Send a standard error response
   */   
    static error(res, message = 'Error occurred', statusCode = 500, errors = null) {
        const response = {
            success: false,
            message,
        };
        if(errors){
            response.errors=errors;
        }
        return res.status(statusCode).json(response);

    }
}

module.exports = ApiResponse;

